import type {Request,Response,NextFunction} from 'express';
import {authenticatedUserId} from './sessionAuth.js';
const counts=new Map<string,{count:number;until:number}>();
const windowMs=5*60*1000,maxCalls=30;
// An account-scoped burst limit for the existing single Render instance. It is not a billing cap.
export function limitStudyAI(req:Request,res:Response,next:NextFunction){const now=Date.now();for(const [id,bucket] of counts)if(bucket.until<=now)counts.delete(id);const owner=authenticatedUserId(req);const bucket=counts.get(owner)??{count:0,until:now+windowMs};if(bucket.count>=maxCalls){res.setHeader('Retry-After',Math.ceil((bucket.until-now)/1000));res.status(429).json({error:'Too many explanation requests. Please try again in a few minutes.'});return;}bucket.count++;counts.set(owner,bucket);next();}
