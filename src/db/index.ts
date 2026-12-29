import Dexie, { type Table } from "dexie";
import type { Card, ReviewState, Deck } from "../types";
import type { StoredStudyState, StoredStudyEvent, StoredStudyPreference, CachedStudyCard, StudyMeta, LegacyStudyClaim } from "../types/study";

export interface StoredUserStats {
  id: 'singleton';
  streak: number;
  stars: number;
  streakDate: string | null;
  lastSessionDate: string | null;
}

export interface StoredUserSettings {
  id: string;
  quizSize: number;
  nativeLang: string;
  learningMode: string;
  preferWhisper: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string;
  customBackground: string | null;
  glassEnabled: boolean;
  avatar: string | null;
  secondaryLang?: string;
  preferredTTSLang?: string;
}

export class SumitomoBenkyoDB extends Dexie {
  cards!: Table<Card>;
  decks!: Table<Deck>;
  reviewStates!: Table<ReviewState>;
  userStats!: Table<StoredUserStats>;
  userSettings!: Table<StoredUserSettings>;
  studyReviews!: Table<StoredStudyState, [string,string,string,string]>;
  studyEvents!: Table<StoredStudyEvent, [string,string]>;
  studyCards!: Table<CachedStudyCard, [string,string]>;
  studyPreferences!: Table<StoredStudyPreference, [string,string]>;
  studyMeta!: Table<StudyMeta, string>;
  studyLegacyClaims!: Table<LegacyStudyClaim,string>;

  constructor() {
    super("SumitomoBenkyoDB");
    this.version(1).stores({
      cards: "id, createdAt, *tags, sourceUrl",
      reviewStates:
        "id, cardId, promptLang, answerLang, nextReviewAt, [cardId+promptLang+answerLang]",
    });
    this.version(2).stores({
      cards: "id, createdAt, *tags, sourceUrl, sourceLang",
      reviewStates:
        "id, cardId, promptLang, answerLang, nextReviewAt, [cardId+promptLang+answerLang]",
      userStats: "id",
      userSettings: "id",
    });
    this.version(3).stores({
      cards: "id, createdAt, *tags, sourceUrl, sourceLang, deckId",
      decks: "id, name, createdAt",
      reviewStates:
        "id, cardId, promptLang, answerLang, nextReviewAt, [cardId+promptLang+answerLang]",
      userStats: "id",
      userSettings: "id",
    });
    this.version(4).stores({
      cards: "id, createdAt, *tags, sourceUrl, sourceLang, deckId, audioUrl",
      decks: "id, name, createdAt",
      reviewStates:
        "id, cardId, promptLang, answerLang, nextReviewAt, [cardId+promptLang+answerLang]",
      userStats: "id",
      userSettings: "id",
    });
    // Existing unscoped stores are left unchanged as a legacy recovery archive.
    this.version(5).stores({
      studyReviews: '[ownerId+cardId+promptLang+answerLang], ownerId, [ownerId+cardId]',
      studyEvents: '[ownerId+id], ownerId, [ownerId+reviewedAt]',
      studyCards: '[ownerId+id], ownerId',
      studyPreferences: '[ownerId+key], ownerId',
      studyMeta: 'ownerId',
    });
    this.version(6).stores({studyLegacyClaims:'id,ownerId'});
  }
}

export const db = new SumitomoBenkyoDB();
