// Synthetic load on Node + IndexedDB emulator. No production keys or live data.
// Times include normalization and validation. The bridge models AES-GCM byte costs,
// not Android Keystore IPC. Cold means reopened DB, not OS/application startup.
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { commit, db } from "../src/db";
import { emptyData, defaultAccount, accountBalance } from "../src/ledger";
import { uid, type Tx } from "../src/model";
import { aggregate, today } from "../src/finance";
import { ingest, options } from "../src/inbox";
import { historyRows } from "../src/history";
import { exchange } from "../src/family";
import { balanceChecks } from "../src/reconcile";

const key = randomBytes(32);
let sealedBytes = 0;
Object.defineProperty(globalThis,"window",{configurable:true, value:{ LedgerVault: {
  seal(label: string, value: string) {
    const iv=randomBytes(12), c=createCipheriv("aes-256-gcm",key,iv);
    c.setAAD(Buffer.from(label));
    const box=Buffer.concat([iv,c.update(value),c.final(),c.getAuthTag()]);
    sealedBytes+=box.length;
    return box.toString("base64");
  },
  open(label: string, value: string) {
    const box=Buffer.from(value,"base64");
    const c=createDecipheriv("aes-256-gcm",key,box.subarray(0,12));
    c.setAAD(Buffer.from(label)); c.setAuthTag(box.subarray(-16));
    return Buffer.concat([c.update(box.subarray(12,-16)),c.final()]).toString();
  }
}}});
for (const rows of [100,1000,10000,50000]) {
  const stats:Record<string,number>={rows};
  async function ms<T>(field:string, fn:()=>T|Promise<T>) {
    const t=performance.now(), value=await fn();
    stats[field]=Math.round((performance.now()-t)*100)/100;
    return value;
  }
  await db.delete(); await db.open();
  const initial=await commit("");
  const data=emptyData(),a=defaultAccount(data,"EUR"),self=uid(),date=today();
  data.settings.members=[{id:self,name:"Synthetic"}];
  a.member=self;
  const category=data.cats.find(c=>c.type==="out")!.id;
  const make=():Tx=>({id:uid(),type:"out",amount:100,currency:"EUR",description:"Synthetic",account:a.id,category,
    method:0,notes:"",tags:"",auto:null,created:Date.now(),date});
  data.transactions=Array.from({length:rows},make);
  const box=options(data);
  box.auto=true;
  box.mappings.push({source:"bank",last:"1234",account:a.id});
  await commit(initial.revision,()=>data);
  db.close();
  const cold=await ms("coldOpen",async()=>{await db.open();return commit("")});
  const warm=await ms("warmLoad",()=>commit(""));
  assert.equal(cold.revision,warm.revision);
  sealedBytes=0;
  const edited=await ms("insert",()=>commit(warm.revision,d=>{d.transactions.push(make())}));
  stats.insertSealedBytes=sealedBytes;
  const posted=await ms("bankPost",()=>commit(edited.revision,d=>{
    ingest(d,{id:uid(),key:uid(),source:"bank",time:Date.now(),text:"Purchase approved: EUR 12.00. Merchant: MAXI 045. ****1234"})
  }));
  const d=posted.data;
  assert.equal(d.transactions.length,rows+2);
  await ms("reconcile",()=>{balanceChecks(d);assert.equal(accountBalance(d,a),-(rows+1)*100-1200)});
  await ms("search",()=>historyRows(d,date.slice(0,7),{all:"1",q:"synthetic"}));
  await ms("sort",()=>[...d.transactions].sort((a,b)=>b.created-a.created));
  await ms("chart",()=>aggregate(d,d.transactions));
  await ms("syncSummary",()=>exchange(d,date.slice(0,7),self));
  stats.heapMiB=Math.round(process.memoryUsage().heapUsed/1048576);
  stats.peakRssMiB=Math.round(process.resourceUsage().maxRSS/1024);
  console.log("LEDGER_BENCH",JSON.stringify(stats));
}
await db.delete();
