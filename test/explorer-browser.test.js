const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {execFileSync,spawnSync} = require("node:child_process");
const {example} = require("../src/rails");
const {initial} = require("../src/state");
const chrome = process.env.CHROME_BIN || "google-chrome";
const available = spawnSync(chrome,["--version"]).status === 0;

function smoke(){
  const q = s=>document.querySelector(s);
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const click=s=>{check(q(s),s);q(s).click()};
  try{
    if(sessionStorage.getItem("recheck")){
      check(q("main").dataset.page==="explorer","default page on reload");
      check(q(".cxConfirmed"),"confirmation after reload");
      document.body.dataset.smoke="pass";
      return;
    }
    click("[data-view=explorer]");
    const cards=document.querySelectorAll("#explorer .cxCard");
    check(cards.length===7,"multi rail card count");
    check(cards[0].getBoundingClientRect().width===204,"card size");
    check(q(".cxViewport").clientWidth>240,"canvas width");
    check(q("path[data-a]"),"missing power links");
    click("[data-mode=nets]");
    check(document.querySelectorAll(".cxVerified").length===2,"net membership");
    click("[data-mode=inventory]");
    check(!q("path[data-a]"),"inventory wires");
    click("[data-mode=power]");
    q('.cxCard[title^="U8 "]').click();
    const supply=q(".cxInspect select");
    supply.value="VR1";
    supply.dispatchEvent(new Event("change"));
    const confirm=[...document.querySelectorAll(".cxInspect button")].find(b=>b.textContent==="Confirm supply");
    confirm.click();confirm.click();
    const board=JSON.parse(localStorage.getItem("prism-board-v1"));
    check(board.confirmations?.[0]?.join()==="VR1,U8","supply save");
    check(q(".cxConfirmed"),"confirmation display");
    click("[data-view=settings]");
    const mode=q(".cxPrefs select");
    mode.value="explorer";mode.dispatchEvent(new Event("change"));
    check(JSON.parse(localStorage.getItem("prism-explorer-v1")).home==="explorer","preferences");
    click("#helpDesk");click("#policyTab");
    check(q("#helpDialog").open && q("#privacyCopy").innerText.includes("Retention"),"privacy");
    click("#closeHelp");
    sessionStorage.setItem("recheck","1");
    history.replaceState(null,"",location.href.split("#")[0]);
    location.reload();
  }catch(e){document.body.dataset.smoke=e.message}
}

test("standalone Chrome renders the three views and persists a correction", {skip:!available && !process.env.GITHUB_ACTIONS}, ()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"prism-test-"));
  try{
    execFileSync(process.execPath,["build.mjs"]);
    const state={...initial(),base:example,bom:example,contacts:[["U8","1","CLK",""],["M1","2","CLK",""]]};
    const file=path.join(dir,"workspace.html");
    const html=fs.readFileSync("dist/index.html","utf8")
      .replace("<body>",()=>'<body><script>if(!sessionStorage.getItem("recheck"))localStorage.setItem("prism-board-v1",'+JSON.stringify(JSON.stringify(state))+')</script>')
      .replace("</body>",()=>"<script>setTimeout("+smoke.toString()+",100)</script></body>");
    fs.writeFileSync(file,html);
    const result=spawnSync(chrome,["--headless","--disable-dev-shm-usage","--user-data-dir="+dir+"/profile","--window-size=1440,900","--virtual-time-budget=3000","--dump-dom",pathToFileURL(file).href],{timeout:35000,encoding:"utf8",maxBuffer:12000000});
    assert.equal(result.status,0,result.error?.message || result.stderr?.slice(-500));
    assert.equal(result.stdout.match(/<body[^>]*data-smoke="([^"]*)"/)?.[1],"pass");
  } finally {fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
});

test("editing a reused designator drops stale contacts and confirmation",()=>{
  const {update}=require("../src/state");
  let board={...initial(),base:example,bom:example,contacts:[["U8","1","CLK",""],["M1","2","CLK",""]]};
  const save=op=>board=update(board,{version:board.version,type:"save",reuseContacts:true,csv:board.bom,...op},"Reviewer");
  save({confirm:["VR2","U8"]});
  save({csv:board.bom.replace("6,8.4,1300","6,8.4,1800")});
  assert.deepEqual(board.confirmations,[["VR2","U8"]]);
  assert.equal(board.contacts.length,2);
  save({csv:board.bom.replace("U8,LOGIC","U8,REPLACEMENT")});
  assert.deepEqual(board.confirmations,[]);
  assert.deepEqual(board.contacts,[["M1","2","CLK",""]]);
});
