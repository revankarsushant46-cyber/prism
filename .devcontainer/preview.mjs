import {createServer} from "node:http";
import {readFile} from "node:fs/promises";

// Only expose the bundled app, never the checkout or development credentials.
// Codespaces forwards localhost privately by default.
const app = new URL("../dist/index.html",import.meta.url);
createServer(async (req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(!["HEAD","GET"].includes(req.method)){
    res.writeHead(405,{Allow:"GET, HEAD"}).end();
    return;
  }
  if(!["/","/index.html"].includes(req.url.split("?")[0])){
    res.writeHead(404).end();
    return;
  }
  try {
    const html=await readFile(app);
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
    res.end(req.method==="HEAD" ? undefined : html);
  }catch{
    res.writeHead(503,{"Content-Type":"text/plain"}).end("Build Prism with npm run build and reload.");
  }
}).listen(3000,"127.0.0.1",()=>console.log("Prism at http://localhost:3000"));
