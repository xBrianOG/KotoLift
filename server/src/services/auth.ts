import * as jose from 'jose';
import bcrypt from 'bcryptjs';
import { getAccountStore } from './accountStore.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getJwtSigningSecret, verifyAuthenticatedSession } from './sessionAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APPLE_JWKS_URI = 'https://appleid.apple.com/auth/keys';
// Session signing and verification share one explicit server secret.
const APPLE_CLIENT_ID = process.env.APPLE_CLIENT_ID || 'com.kotolift.app';

const JWKS = jose.createRemoteJWKSet(new URL(APPLE_JWKS_URI));

const allowLocalFileStore = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
const DATA_DIR = path.join(__dirname, '../../data');
const USERS_FILE = path.join(DATA_DIR, 'email-users.json');
function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
function getSupabaseClient() { return getAccountStore(); }

// --- File-based fallback storage ---

interface FileEmailUser {
  id: string;
  email: string;
  passwordHash: string;
  name?: string;
  createdAt: number;
}

function readUsersFile(): Record<string, FileEmailUser> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('[Auth] Failed to read users file:', err);
  }
  return {};
}

function writeUsersFile(users: Record<string, FileEmailUser>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

// --- Exported types ---

export interface AppleUser {
  id: string;
  email?: string;
  name?: string;
  createdAt: number;
}

export interface EmailUser {
  id: string;
  email: string;
  passwordHash: string;
  name?: string;
  createdAt: number;
}

// --- Apple auth ---

export async function verifyAppleToken(identityToken: string): Promise<AppleUser> {
  try {
    const { payload } = await jose.jwtVerify(identityToken, JWKS, {
      issuer: 'https://appleid.apple.com',
      audience: APPLE_CLIENT_ID,
      algorithms: ['RS256']
    });

    const sub = payload.sub;
    const email = payload.email as string | undefined;

    if (!sub) {
      throw new Error('Missing sub claim');
    }

    return {
      id: sub,
      email,
      name: undefined,
      createdAt: Date.now()
    };
  } catch (err: any) {
    throw new Error(`Token verification failed: ${err.message}`);
  }
}

export async function createSessionToken(user: AppleUser): Promise<string> {
  const secret = getJwtSigningSecret();
  return new jose.SignJWT({ sub: user.id, email: user.email, name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret);
}

interface AnyUser {
  id: string;
  email?: string;
  name?: string;
}

export async function createGenericSessionToken(user: AnyUser): Promise<string> {
  const secret = getJwtSigningSecret();
  return new jose.SignJWT({ sub: user.id, email: user.email, name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret);
}

export async function verifySessionToken(token: string): Promise<{ sub: string; email?: string; name?: string } | null> {
  try {
    return await verifyAuthenticatedSession(token);
  } catch {
    return null;
  }
}

// --- Email auth (Supabase with file-based fallback) ---

export async function registerEmailUser(email: string, password: string, name?: string): Promise<EmailUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name?.trim() || undefined;


  const passwordHash = await bcrypt.hash(password.trim(), 8);

  if (isSupabaseConfigured()) {
    try {
      const client = getSupabaseClient();

      const { data: existing } = await client
        .from('email_users')
        .select('id')
        .eq('email', cleanEmail)
        .single();

      if (existing) {
        throw new Error('Email already registered');
      }

      const { data, error } = await client
        .from('email_users')
        .insert({ email: cleanEmail, password_hash: passwordHash, name: cleanName || null })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') throw new Error('Email already registered');
        throw new Error('Account service unavailable');
      }

      return {
        id: data.id,
        email: data.email,
        passwordHash: data.password_hash,
        name: data.name,
        createdAt: new Date(data.created_at).getTime()
      };
    } catch (err: any) {
      if (err.message === 'Email already registered') throw err;
      console.error('[Auth] Account registration failed');
      throw new Error('Account service unavailable');
    }
  }

  // File-based local development storage is never a competing production identity store.
  if (!allowLocalFileStore) throw new Error('Account service unavailable');
  const users = readUsersFile();
  if (users[cleanEmail]) {
    throw new Error('Email already registered');
  }

  const user: FileEmailUser = {
    id: `email-${Date.now()}`,
    email: cleanEmail,
    passwordHash,
    name: cleanName,
    createdAt: Date.now()
  };
  users[cleanEmail] = user;
  writeUsersFile(users);

  return user;
}

export async function verifyEmailUser(email: string, password: string): Promise<EmailUser> {
  const cleanEmail = email.trim().toLowerCase();


  if (isSupabaseConfigured()) {
    try {
      const client = getSupabaseClient();

      const { data, error } = await client
        .from('email_users')
        .select('id, email, password_hash, name, created_at')
        .eq('email', cleanEmail)
        .single();


      // Handle case where .single() returns "no rows" error vs actual error
      
      if (!error && data) {
        const valid = await bcrypt.compare(password.trim(), data.password_hash);
        if (!valid) {
          throw new Error('Invalid email or password');
        }
        return {
          id: data.id,
          email: data.email,
          passwordHash: data.password_hash,
          name: data.name,
          createdAt: new Date(data.created_at).getTime()
        };
      }

      if (error?.code === 'PGRST116' || !data && !error) throw new Error('Invalid email or password');
      throw new Error('Account service unavailable');
    } catch (err: any) {
      if (err.message === 'Invalid email or password') throw err;
      console.error('[Auth] Account verification failed');
      throw new Error('Account service unavailable');
    }
  }

  // File-based local development storage is never a competing production identity store.
  if (!allowLocalFileStore) throw new Error('Account service unavailable');
  const users = readUsersFile();
  const user = users[cleanEmail];
  if (!user) {
    throw new Error('Invalid email or password');
  }

  const valid = await bcrypt.compare(password.trim(), user.passwordHash);
  if (!valid) {
    throw new Error('Invalid email or password');
  }

  return user;
}

export async function createEmailSessionToken(user: EmailUser, rememberMe?: boolean): Promise<string> {
  const secret = getJwtSigningSecret();
  const expirationTime = rememberMe ? '30d' : '1d';
  
  return new jose.SignJWT({ sub: user.id, email: user.email, name: user.name, type: 'email' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expirationTime)
    .sign(secret);
}

// --- Google OAuth ---

interface GoogleUserData {
  googleId: string;
  email: string;
  name?: string;
  picture?: string;
}

export async function findOrCreateGoogleUser(googleData: GoogleUserData) {
  const cleanEmail = googleData.email.trim().toLowerCase();
  const cleanName = googleData.name?.trim() || undefined;


  if (isSupabaseConfigured()) {
    try {
      const client = getSupabaseClient();

      // Maintain the established provider subject/ID, even if an email has changed.
      // A matching email alone is not consent to link two sign-in identities.
      const { data: linked, error: linkedError } = await client.from('email_users').select('id,email,name,google_id').eq('google_id', googleData.googleId).maybeSingle();
      if (linkedError) throw new Error('Google identity lookup failed');
      if (linked) return { id: linked.id, email: linked.email, name: linked.name || cleanName, googleId: googleData.googleId, picture: googleData.picture };
      const { data: existing, error: existingError } = await client.from('email_users').select('id').eq('email', cleanEmail).maybeSingle();
      if (existingError) throw new Error('Google identity lookup failed');
      if (existing) throw new Error('google_link_required');

      // Create new user
      const { data, error } = await client
        .from('email_users')
        .insert({ 
          email: cleanEmail, 
          name: cleanName || null,
          google_id: googleData.googleId,
          google_picture: googleData.picture || null,
          password_hash: 'google-oauth' // Placeholder for OAuth users
        })
        .select()
        .single();

      if (error) {
        throw new Error('Google identity service unavailable');
      }

      return {
        id: data.id,
        email: data.email,
        name: data.name,
        googleId: googleData.googleId,
        picture: googleData.picture
      };
    } catch (err) {
      console.error('[Auth] Google identity resolution failed');
      throw err;
    }
  }

  throw new Error('Google identity service requires the account database');
}

export async function createGoogleUser(googleData: GoogleUserData) {
  return findOrCreateGoogleUser(googleData);
}
