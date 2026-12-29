export default function handler(_req:any,res:any){res.setHeader("Cache-Control","no-store");res.status(410).json({error:"Use the authenticated learning API."});}
