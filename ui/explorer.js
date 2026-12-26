import { circuit, port } from "../src/circuit";
import { layout } from "../src/graph-layout";
import { read, serialize } from "../src/rails";
import { node } from "./studio";

const modes = { inventory:"Components", power:"Power distribution", nets:"Connectivity" };
const ns = "http://www.w3.org/2000/svg";
const value = (v,unit) => Number.isFinite(v) ?
  v.toLocaleString("en-US",{maximumFractionDigits:3})+" "+unit : "—";
function button(label,action) {
  const b=node("button",label);
  b.type="button";
  b.onclick=action;
  return b;
}
const symbols={
  Supply:"M1 12H9 M9 3V21 M14 7V17 M14 12H23 M3 5H7 M5 3V7",
  Resistor:"M1 12H4L6 7L9 17L12 7L15 17L18 7L20 12H23",
  Capacitor:"M1 12H9 M9 4V20 M15 4V20 M15 12H23",
  Inductor:"M1 12H3 Q6 1 9 12 Q12 1 15 12 Q18 1 21 12H23",
  Converter:"M1 12H4 M20 12H23 M4 4H20V20H4Z M5 19L19 5 M7 8H12 M12 16H17",
  Switch:"M1 12H6L17 5 M17 12H23",
  Diode:"M1 12H7V5L17 12L7 19V12 M17 5V19 M17 12H23",
  Connector:"M2 8H12V16H2 M16 5V19 M16 12H23",
  Net:"M2 12H22 M12 2V22 M10 10H14V14H10Z",
  IC:"M5 5H19V19H5Z M9 1V5 M15 1V5 M9 19V23 M15 19V23 M1 9H5 M1 15H5 M19 9H23 M19 15H23",
};
function symbol(kind) {
  const svg=document.createElementNS(ns,"svg"), path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",kind==="LED"?symbols.Diode+" M12 4L15 1 M17 4L20 1":symbols[kind]||symbols.IC);
  svg.append(path);
  return svg;
}
function walk(start, edges, reverse=false){
  const adj=new Map();
  for(const link of edges){
    const [a,b]=reverse?[link.to,link.from]:[link.from,link.to];
    if(!adj.has(a)) adj.set(a,[]);
    adj.get(a).push(b);
  }
  const seen=new Set([start]);
  for(const id of seen) for(const to of adj.get(id)||[]) seen.add(to);
  return seen;
}

export function explorer(root,state,report,options,save){
  const graph=circuit(report,state);
  const {parts,nets,links,suggestions,drivers}=graph;
  let mode=options.mode==="auto"?(links.length?"power":nets.size?"nets":"inventory"):options.mode;
  let chosen=report.changed.find(id=>parts.has(id))||parts.keys().next().value;
  let peak=options.current==="peak", zoom=1, pos,edges,drag;
  const folded=new Set(), cards=new Map();
  const tools=node("div","","cxTools"),tabs=node("div","","cxTabs");
  const search=node("input",""),status=node("p","","cxNote"), legend=node("div","","cxLegend");
  search.type="search";
  search.placeholder="Find reference or MPN";
  search.setAttribute("aria-label",search.placeholder);
  status.setAttribute("role","status");
  const panel=node("div","","cxBody"),inspector=node("div","","cxInspect");
  const viewport=node("div","","cxViewport"),paper=node("div","","cxPaper"),scene=node("div","","cxScene");
  viewport.tabIndex=0;
  viewport.setAttribute("aria-label","Circuit canvas. Drag the background to pan. Use + or − to zoom and 0 to fit.");
  paper.append(scene); viewport.append(paper); panel.append(viewport,inspector);
  root.replaceChildren(tools,status,panel,legend);
  const current=button("",()=>{peak=!peak;draw(false)});
  for(const [key,title] of Object.entries(modes)){
    const b=button(title,()=>{mode=key;folded.clear();draw()});
    b.dataset.mode=key; tabs.append(b);
  }
  const level=node("output","");
  const fit=()=>scale(Math.min(1,(viewport.clientWidth-6)/pos.width,(viewport.clientHeight-6)/pos.height),true);
  const controls=node("div","","cxControls");
  controls.append(button("−",()=>scale(zoom/1.2)),level,button("+",()=>scale(zoom*1.2)),button("Fit",fit),button("1:1",()=>scale(1)));
  tools.append(tabs,current,search,controls);
  function scale(next,reset=false,px=viewport.clientWidth/2,py=viewport.clientHeight/2){
    const ratio=Math.min(3,Math.max(reset ? .001 : .05,next))/zoom;
    zoom*=ratio;
    const x=(viewport.scrollLeft+px)*ratio-px, y=(viewport.scrollTop+py)*ratio-py;
    scene.style.transform="scale("+zoom+")";
    paper.style.width=pos.width*zoom+"px"; paper.style.height=pos.height*zoom+"px";
    level.textContent=Math.round(zoom*100)+"%";
    viewport.scrollTo(reset?0:x,reset?0:y);
  }
  viewport.onwheel=e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    e.preventDefault();
    const box=viewport.getBoundingClientRect();
    scale(zoom*(e.deltaY<0 ? 1/.85 : .85),false,e.clientX-box.left,e.clientY-box.top);
  };
  viewport.onkeydown=e=>{
    if(["+","=","-","0"].includes(e.key)){
      e.preventDefault();
      if(e.key==="0") fit(); else scale(zoom*(e.key==="-" ? .8 : 1.25));
    }
  };
  viewport.onpointerdown=e=>{
    if(e.button!==0||e.target.closest("button")||e.pointerType==="touch")return;
    viewport.setPointerCapture(e.pointerId);
    drag=[e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop];
  };
  viewport.onpointermove=e=>{if(drag)viewport.scrollTo(drag[0]-e.clientX,drag[1]-e.clientY)};
  viewport.onlostpointercapture=viewport.onpointercancel=viewport.onpointerup=()=>{drag=null};
  function focus(id){
    if(!cards.has(id)){folded.clear();chosen=id;draw(false)}
    const p=pos.positions.get(id);
    if(!p)return;
    if(zoom<.6)scale(1);
    viewport.scrollTo((p.x+102)*zoom-viewport.clientWidth/2,(p.y+36)*zoom-viewport.clientHeight/2);
    select(id);
  }
  search.oninput=()=>{
    const query=search.value.trim().toUpperCase();
    if(!query){ search.setCustomValidity(""); return }
    const match=parts.get(query)||[...parts.values()].find(p=>[p.ref,p.mpn,p.value].some(v=>v?.toUpperCase().includes(query)));
    if(match){search.setCustomValidity("");focus(match.ref)}
    else search.setCustomValidity("No matching part");
  };
  search.onsearch=()=>{if(!search.value)search.setCustomValidity("")};
  function select(id){
    chosen=id;
    const branch=new Set([...walk(id,edges),...walk(id,edges,true)]);
    for(const [key,el] of cards){
      el.setAttribute("aria-pressed",String(key===id));
      el.classList.toggle("cxDim",branch.size>1&&!branch.has(key));
    }
    for(const line of scene.querySelectorAll("path[data-a]")){
      line.classList.toggle("cxHot",branch.has(line.dataset.a)&&branch.has(line.dataset.b));
    }
    inspector.replaceChildren();
    const p=parts.get(id);
    if(!p){
      const net=id.slice(1);
      inspector.append(node("small","NETLIST · VERIFIED"),node("h3",net));
      for(const [ref,pins] of nets.get(net)||[]){
        const b=button(ref+" · "+pins.join(", "),()=>focus(ref));
        b.disabled=!parts.has(ref);inspector.append(b);
      }
      return;
    }
    const link=links.find(l=>l.to===id);
    inspector.append(node("small","COMPONENT · "+p.kind),node("h3",id+" · "+(p.value||p.mpn||"Unspecified")),
      node("p",[p.mpn,p.footprint,p.role].filter(Boolean).join(" · ")||"No engineering role assigned."));
    if(mode==="power"&&(folded.has(id)||edges.some(l=>l.from===id))){
      inspector.append(button(folded.has(id)?"Expand branch":"Collapse branch",()=>{
        folded.has(id)?folded.delete(id):folded.add(id);draw(false)
      }));
    }
    const memberships=[...nets].filter(([,m])=>m.has(id));
    if(memberships.length){
      inspector.append(node("small","PIN MEMBERSHIP · VERIFIED"));
      for(const [net,m] of memberships)inspector.append(button(net+" · "+m.get(id).join(", "),()=>{
        mode="nets";folded.clear();chosen="@"+net;draw();focus(chosen);
      }));
    }
    if(link)inspector.append(node("p",link.evidence+" · "+link.from+" → "+id+" via "+link.name));
    if(p.solved)inspector.append(node("p","Output "+value(p.solved.voltage,"V")+" · Peak "+value(p.solved.peak,"mA")+" · Limit "+value(p.solved.limit,"mA")));
    if(!p.role)inspector.append(node("p","Unknown role. Assign a supply, converter, series element, passive or load in the rail editor."));
    const proposed=suggestions.get(id);
    if(proposed?.size)inspector.append(node("p","Inferred from pin functions · "+[...proposed].join(", ")+". Verify direction and supply before connecting.","cxWarn"));
    const field=port(p);
    if(field&&!graph.legacy&&drivers.size&&state.canEdit!==false){
      const pick=node("select","");
      pick.setAttribute("aria-label","Supply for "+id);
      pick.add(new Option("Select a supply",""));
      for(const [rail,ref] of drivers)if(ref!==id)pick.add(new Option(ref+" · "+rail,ref));
      pick.value=link?.from||"";
      const error=node("p","","cxWarn");
      let pending=false;
      pick.onchange=()=>{pending=false;apply.textContent="Confirm supply";error.textContent=""};
      const apply=button("Confirm supply",async()=>{
        if(!pick.value){error.textContent="Choose a supply first.";return}
        const source=parts.get(pick.value);
        if(!pending){
          pending=true;
          error.textContent=source.ref+" → "+id+" on "+source.rail+". Saving creates a revision and clears final approval.";
          apply.textContent="Save revision";
          return;
        }
        apply.disabled=true;
        try{
          const draft=read(state.bom);
          draft.get(id)[field]=source.rail;
          await save({type:"save",csv:serialize(draft),contacts:state.contacts||[],confirm:[source.ref,id]});
        }catch(err){error.textContent=err.message;apply.disabled=false}
      });
      inspector.append(node("small","MODELED SUPPLY"),pick,apply,error);
    }
    if(!graph.legacy&&state.canEdit!==false)
      inspector.append(button("Edit roles & limits",()=>document.getElementById("editor").click()));
    inspector.append(node("small","RELATED PARTS"));
    for(const l of links.filter(l=>l.from===id||l.to===id)){
      const other=l.from===id?l.to:l.from;
      inspector.append(button(other+" · "+l.name,()=>focus(other)));
    }
  }
  function draw(reset=true){
    cards.clear();scene.replaceChildren();legend.replaceChildren();
    for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    const power=mode==="power", inventory=mode==="inventory";
    current.hidden=!power||graph.legacy;
    current.textContent=peak?"Peak · switch to steady":"Steady · switch to peak";
    const hidden=new Set(), items=[], wired=new Set();
    edges=[];
    if(inventory){
      status.textContent=parts.size+" parts · Groups are display hints. Toggle groups below to focus the inventory.";
      for(const [kind,refs] of graph.groups){
        const b=button(kind+" · "+refs.length,()=>{
          if(folded.has(kind))folded.delete(kind);
          else if(folded.size+1<graph.groups.size)folded.add(kind);
          draw();
        });
        b.setAttribute("aria-pressed",String(!folded.has(kind)));
        legend.append(b);
        if(folded.has(kind))for(const ref of refs)hidden.add(ref);
      }
    }else if(power){
      status.textContent=graph.legacy?"Legacy single rail · U1 supplies the listed loads.":
        links.length+" modeled links · "+(report.missing?.length?report.missing.slice(0,3).join(" / ")+". Edit roles and limits.":"Saved operating assumptions");
      legend.textContent="Declared = board fields · Confirmed = manual · Dashed amber = inferred only · — = unknown";
      edges=links.slice();
      for(const [id,options] of suggestions)if(options.size===1&&!links.some(l=>l.to===id)&&parts.get(id).role==="load")
        edges.push({from:[...options][0],to:id,evidence:"Inferred"});
      for(const id of folded)for(const other of walk(id,edges))if(id!==other)hidden.add(other);
    }else {
      status.textContent=nets.size?nets.size+" named nets · Select a net to inspect pins. Lines have no implied direction.":
        "Connectivity unknown. Import a KiCad .net export with pin numbers. A BOM alone cannot establish wiring.";
      for(const [net,members] of nets){
        const id="@"+net;
        items.push({id,kind:"Net",title:net,line:members.size+" members",note:"Verified · netlist"});
        for(const ref of members.keys())if(parts.has(ref)){
          wired.add(ref);edges.push({from:id,to:ref,evidence:"Verified"});
        }
      }
      legend.textContent="Verified means recorded in the imported netlist. It does not certify the assembled board.";
    }
    const incoming=new Map(edges.map(edge=>[edge.to,edge]));
    const byRail=new Map((report.rails||[]).map(p=>[p.rail,p.voltage]));
    const ordered=inventory?[...graph.groups.values()].flat().map(ref=>parts.get(ref)):[...parts.values()];
    for(const p of ordered){
      if(hidden.has(p.ref))continue;
      const current=p.solved?.[peak?"peak":"steady"]??(p.role==="load"?(peak&&!graph.legacy?p.peak:p.load):graph.legacy&&p.ref==="U1"?report.checks[0].value:null);
      const limit=p.solved?.limit??p.limit;
      const over=power&&Number.isFinite(current)&&Number.isFinite(limit)&&current>limit;
      const link=incoming.get(p.ref);
      const loss=report.switches?.find(s=>s.ref===p.ref);
      const note=power?(over?"Over by "+value(current-limit,"mA"):folded.has(p.ref)?"Collapsed":link?.evidence||p.role||"Unknown"):
        inventory?p.kind:wired.has(p.ref)?"Verified · pins":"Unknown pins";
      items.push({id:p.ref,kind:p.kind,title:p.ref+(power&&p.rail?" · "+p.rail:""),
        line:power&&p.role==="series"?value(peak?loss?.peakLoss:loss?.loss,"W")+" loss":
          power?(value(byRail.get(p.rail),"V")+" · "+value(current,"mA")):p.value||p.mpn||p.footprint||"No part details",note,over,current});
    }
    edges=edges.filter(e=>!hidden.has(e.to)&&!hidden.has(e.from));
    pos=layout(items,edges,options.spacing==="compact");
    scene.style.width=pos.width+"px";scene.style.height=pos.height+"px";
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("width",pos.width);svg.setAttribute("height",pos.height);
    svg.setAttribute("aria-hidden","true");scene.append(svg);
    const records=new Map(items.map(p=>[p.id,p]));
    for(const edge of pos.paths){
      const path=document.createElementNS(ns,"path");
      path.setAttribute("d",edge.d);path.dataset.a=edge.from;path.dataset.b=edge.to;
      path.classList.add("cx"+edge.evidence);
      if(power&&records.get(edge.to).current>0&&edge.evidence!=="Inferred")path.classList.add("cxFlow");
      svg.append(path);
    }
    for(const item of items){
      const {x,y}=pos.positions.get(item.id);
      const card=button("",()=>select(item.id));
      card.className="cxCard"+(item.over?" cxOver":"");
      card.style.left=x+"px"; card.style.top=y+"px";
      card.title=[item.title,item.line,item.note].join(" · ");
      card.append(symbol(item.kind),node("b",item.title),node("span",item.line),node("small",item.note));
      cards.set(item.id,card);scene.append(card);
    }
    if(!cards.has(chosen))chosen=items[0]?.id;
    if(chosen)select(chosen);
    if(reset){
      scale(1,true);
      if(options.start==="fit")fit();
    }else scale(zoom);
  }
  draw();
}
