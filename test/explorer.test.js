const test = require("node:test");
const assert = require("node:assert/strict");
const {circuit, retain} = require("../src/circuit");
const {layout} = require("../src/graph-layout");
const {contacts} = require("../src/netlist");

const rows = [
  {ref:"BAT9",role:"source",rail:"DC",mpn:"AAA"},
  {ref:"REG7",role:"converter",input:"DC",rail:"IO",mpn:"buck"},
  {ref:"IC4",role:"load",value:"STM32",rail:"IO",mpn:"STM32"},
  {ref:"BAT2",role:"source",rail:"aux",mpn:"BBB"},
  {ref:"S3",role:"load",rail:"aux",value:"Pressure sensor"},
  {ref:"C3",role:"passive"}
];
test("sparse inventory preserves disconnected parts without inferred wiring",()=>{
 const g=circuit({rows:[{ref:"R9"},{ref:"X2",value:"sensor"}],rails:[]},{});
 assert.equal(g.parts.size,2);
 assert.equal(g.links.length,0);
 assert.equal(g.nets.size,0);
});
test("multi-root power model and separate passive inventory",()=>{
 const g=circuit({rows,rails:[]},{});
 assert.deepEqual(g.links.map(l=>[l.from,l.to]),[["BAT9","REG7"],["REG7","IC4"],["BAT2","S3"]]);
 assert.equal(g.parts.get("IC4").kind,"Controller");
 assert.equal(g.parts.get("S3").kind,"Sensor");
 assert.equal(g.groups.get("Capacitor")[0],"C3");
});
test("pin evidence is separate from power assumptions",()=>{
 const raw='(export (nets (net (name IO)(node(ref REG7)(pin 1)(pinfunction OUT))(node(ref IC4)(pin 2)(pinfunction VDD)))(net(name SDA)(node(ref IC4)(pin 7))(node(ref S3)(pin 4)))))';
 const g=circuit({rows,rails:[]},{contacts:contacts(raw)});
 assert.equal(g.nets.get("SDA").size,2);
 assert.deepEqual([...g.suggestions.get("IC4")],["REG7"]);
 assert.equal(g.links[1].evidence,"Declared");
 assert.throws(()=>contacts('(export(nets(net(name V)(node(ref C1)(pin 1)))(net(name G)(node(ref C1)(pin 1)))))'));
});
test("reusing a designator with a different part resets confirmation",()=>{
 const saved=retain(rows,rows,[],["REG7","IC4"]);
 assert.deepEqual(retain(rows,rows,saved),saved);
 assert.deepEqual(retain(rows,rows.map(p=>p.ref==="IC4"?{...p,mpn:"new"}:p),saved),[]);
 assert.throws(()=>retain(rows,rows,[],["BAT9","IC4"]));
});
test("layouts use unique cells, route orthogonally and terminate for cycles",()=>{
 for(const count of [1,8,120,1000]){
 const nodes=Array.from({length:count},(_,id)=>({id}));
 const edges=nodes.slice(1).map(({id})=>({from:Math.floor((id-1)/3),to:id}));
 const l=layout(nodes,edges);
 assert.equal(l.paths.length,edges.length);
 assert.equal(new Set([...l.positions.values()].map(v=>v.x+","+v.y)).size,count);
 assert.ok(l.paths.every(p=>p.d.includes(" H")&&p.d.includes(" V")));
 assert.equal(layout(nodes,[...edges,{from:count-1,to:0}]).positions.size,count);
 }
});
