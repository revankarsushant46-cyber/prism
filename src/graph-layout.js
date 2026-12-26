// Deterministic layered placement. Disconnected devices get their own lane.
function layout(nodes, links, compact = false) {
  const ids = new Set(nodes.map(n=>n.id));
  const incoming = new Map(), outgoing = new Map();
  for (const id of ids) { incoming.set(id,[]); outgoing.set(id,[]); }
  for (const {from,to} of links) {
    if (!ids.has(from) || !ids.has(to)) continue;
    incoming.get(to).push(from);
    outgoing.get(from).push(to);
  }
  const step = compact ? 88 : 112, pitch=288, positions=new Map();
  const depth=new Map(), queue=[], remaining=new Map(), isolated=[];
  for (const id of ids) {
    const count=incoming.get(id).length;
    remaining.set(id,count);
    if (!count && !outgoing.get(id).length) isolated.push(id);
    else if (!count) queue.push(id);
  }
  for (let i=0;i<queue.length;i++) {
    const a=queue[i];
    for (const b of outgoing.get(a)) {
      depth.set(b,Math.max(depth.get(b)||0,(depth.get(a)||0)+1));
      remaining.set(b,remaining.get(b)-1);
      if (!remaining.get(b)) queue.push(b);
    }
  }
  // Unexpected cycles are shown separately, never followed recursively.
  for (const [id,n] of remaining) if(n) isolated.push(id);
  const layers=[];
  for(const id of queue) (layers[depth.get(id)||0]??=[]).push(id);
  const order=new Map();
  function sweep(lanes,adjacent) {
    for(const lane of lanes) {
      const rank = new Map(lane.map((id,i)=>{
        const neighbours=adjacent.get(id).filter(k=>order.has(k));
        return [id,neighbours.length ? neighbours.reduce((s,k)=>s+order.get(k),0)/neighbours.length : i];
      }));
      lane.sort((a,b)=>rank.get(a)-rank.get(b));
      lane.forEach((id,i)=>order.set(id,i));
    }
  }
  for(let i=0;i<3;i++){ sweep(layers,incoming); sweep([...layers].reverse(),outgoing); }
  const rows=Math.max(0,...layers.map(l=>l.length));
  layers.forEach((lane,col)=>lane.forEach((id,i)=>{
    positions.set(id,{x:28+col*pitch,y:28+((i+.5)*rows/lane.length-.5)*step});
  }));
  const columns=Math.min(3,isolated.length);
  isolated.forEach((id,i)=>positions.set(id,{
    x:28+(i%columns)*pitch,y:28+(rows+Math.floor(i/columns))*step
  }));
  const paths=[];
  for(const edge of links) {
    const a=positions.get(edge.from), b=positions.get(edge.to);
    if (!a || !b || b.x<=a.x || remaining.get(edge.to)) continue;
    const x=a.x+204, y=a.y+36, end=b.y+36;
    const channel=x+16+(order.get(edge.from)%7)*8;
    paths.push({...edge,d:"M"+x+" "+y+" H"+channel+" V"+end+" H"+b.x});
  }
  return {positions,paths,width:Math.max(1,layers.length,columns)*pitch-28,
    height:56+(rows+Math.ceil(isolated.length/(columns||1)))*step};
}
module.exports={layout};
