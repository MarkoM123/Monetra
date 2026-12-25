// Synthetic, temporary store preview dataset; never bundled and never uses user data.
import { emptyData, snapshot, defaultAccount } from "../src/ledger";
import { today } from "../src/finance";
import { schema, uid } from "../src/model";
import { writeFileSync } from "node:fs";
const d = emptyData();
const date = today(), month = date.slice(0,7), maxDay = Number(date.slice(8));
const when = (day: number) => `${month}-${String(Math.min(day,maxDay)).padStart(2,"0")}`;
d.settings = {...d.settings, lang: "en", locale: "en-US", format: "en-GB", theme: "dark"};
const main = defaultAccount(d, "EUR"); main.name = "Everyday"; main.opened = when(1); main.opening = 55000;
const wallet = {...main,id:uid(),name:"Cash wallet",type:"cash" as const,opening:12000,default:false};
const savings = {...main,id:uid(),name:"Savings",type:"savings" as const,opening:240000,default:false};
d.accounts.push(wallet,savings);
const category = (name: string, english: string) => {
  const cat = d.cats.find(c=>c.name===name)!;
  if(!cat) throw Error(name);
  cat.name=english;
  return cat.id;
};
const salary=category("Plata","Salary"), housing=category("Stanovanje","Housing"), rent=category("Kirija","Rent");
const groceries=category("Hrana","Food"), grocery=category("Supermarket","Groceries"), cafe=category("Kafa","Coffee");
const transport=category("Prevoz","Transport"), fuel=category("Gorivo","Fuel"), personal=category("Lično","Personal"), clothes=category("Odeća","Clothing");
const add=(type:"in"|"out",description:string,amount:number,category:string,day:number,account=main.id)=>{
 const at=when(day);
 d.transactions.push({id:uid(),type,description,amount:Math.round(amount*100),currency:"EUR",category,notes:"",tags:"",method:2,account,date:at,created:Date.parse(at)+day,auto:null,fx:snapshot(d,at)});
};
add("in","Demo salary",2400,salary,1);
add("out","Monthly rent",530,rent,2);
add("out","Grocery shop",67.4,grocery,4);
add("out","Fuel",46.5,fuel,8);
add("out","Clothing",85,clothes,11);
add("out","Morning coffee",4.6,cafe,14,wallet.id);
add("out","Grocery shop",42.8,grocery,21);
for(const [cat,amount] of [[null,150000],[groceries,30000],[housing,65000],[transport,18000],[personal,15000]] as const)
 d.budgets.push({id:uid(),category:cat,month,currency:"EUR",amount});
writeFileSync(process.argv[2],JSON.stringify(schema.parse(d)));
