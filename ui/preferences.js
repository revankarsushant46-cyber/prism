import policy from "../PRIVACY.md";
import { node } from "./studio";

const fields = {
  home:["Opening page",{overview:"Overview",explorer:"Circuit Explorer",power:"Power",pcb:"PCB",bom:"Bill of materials",reviews:"Reviews"}],
  mode:["Explorer view",{auto:"Choose from available data",inventory:"Components",power:"Power distribution",nets:"Connectivity"}],
  current:["Initial load display",{steady:"Steady current",peak:"Peak current"}],
  start:["Initial magnification",{actual:"Actual size",fit:"Fit entire circuit"}],
  spacing:["Diagram spacing",{roomy:"Comfortable",compact:"Compact"}],
  canvas:["Canvas finish",{dots:"Drafting dots",plain:"Plain"}],
  motion:["Power path animation",{system:"Follow device",off:"Off"}],
};
const get=id=>document.getElementById(id);
export function setupPreferences(){
  const key="prism-explorer-v1", options={}, selects={};
  let saved;
  try { saved=JSON.parse(localStorage.getItem(key)); } catch {}
  const box=get("preferences"), grid=node("div","","cxPrefs");
  const feedback=node("p","These defaults apply when opening a view. Existing links keep their destination.");
  feedback.setAttribute("role","status");
  function apply(){
    document.documentElement.dataset.canvas=options.canvas;
    document.documentElement.dataset.flow=options.motion;
  }
  function persist(){
    apply();
    try{
      localStorage.setItem(key,JSON.stringify(options));
      feedback.textContent="Saved on this device. Reopen the view to use your defaults.";
    }catch{feedback.textContent="Browser storage unavailable. Changes apply to this session only."}
  }
  for(const [id,[label,choices]] of Object.entries(fields)){
    const wrap=node("label",label),select=node("select","");
    for(const [v,title] of Object.entries(choices))select.add(new Option(title,v));
    if(Object.keys(choices).includes(saved?.[id]))select.value=saved[id];
    options[id]=select.value;
    selects[id]=select;
    select.onchange=()=>{options[id]=select.value;persist()};
    wrap.append(select);grid.append(wrap);
  }
  apply();
  const reset=node("button","Reset view defaults"),help=node("button","Customer support"),privacy=node("button","Privacy policy");
  reset.onclick=()=>{
    for(const [id,select] of Object.entries(selects)){
      select.selectedIndex=0; options[id]=select.value;
    }
    persist();
  };
  const row=node("div","","cxTabs");
  row.append(reset,help,privacy);
  box.append(grid,feedback,row);
  for(const block of policy.trim().split(/\n\n+/)){
    if(block.startsWith("# "))continue;
    get("privacyCopy").append(node(block.startsWith("## ")?"h3":"p",block.replace(/^## /,"")));
  }
  const dialog=get("helpDialog");
  function show(policy){
    get("supportCopy").hidden=policy;
    get("privacyCopy").hidden=!policy;
    get("supportTab").setAttribute("aria-pressed",String(!policy));
    get("policyTab").setAttribute("aria-pressed",String(policy));
    get("helpTitle").textContent=policy?"Prism privacy policy":"Help center";
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  get("helpDesk").onclick=help.onclick=get("supportTab").onclick=()=>show(false);
  privacy.onclick=get("policyTab").onclick=()=>show(true);
  get("closeHelp").onclick=()=>dialog.close();
  return options;
}