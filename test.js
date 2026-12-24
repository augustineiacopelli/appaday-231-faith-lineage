/* node test.js - checks the rules inside index.html. */
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const sandbox={crypto:require('crypto').webcrypto,console,performance};sandbox.window=sandbox;vm.createContext(sandbox);
for(const id of ['fl-layout','fl-traditions','fl-core','fl-demo']){const m=html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)</script>'));vm.runInContext(m[1],sandbox);}
const L=sandbox.FLLayout,T=sandbox.FLTrad,C=sandbox.FLCore,D=sandbox.FLDemo;
let n=0,bad=0;const ok=(name,v)=>{n++;if(!v){bad++;console.log('FAIL '+name);}};
const plain=v=>JSON.parse(JSON.stringify(v));

/* helpers */
function doc(){return C.emptyDoc('t');}
function P(d,id,o={}){d.people[id]=Object.assign(C.newPerson(o.name||id),{id},o,{name:o.name||id});return d.people[id];}
const Y=y=>C.makeDate('year',y);
function E(d,id,person,tradition,type,date,roles){d.events[id]={id,person,tradition,type,label:'',date,place:'',note:'',roles:roles.map(r=>({who:r[0],role:r[1],group:r[2]||'',label:''})),updatedAt:1};return d.events[id];}

/* invented families for layout */
function family(np,seed){const R=L.rng(seed),d=doc(),ids=[];for(let i=0;i<np;i++){const row=Math.floor(i*3/np),id='p'+i;ids.push(id);P(d,id,{house:'h'+row+'_'+Math.floor(i/2)});d.houses['h'+row+'_'+Math.floor(i/2)]={id:'h'+row+'_'+Math.floor(i/2),label:'H',updatedAt:1};}
  const third=Math.floor(np/3);let k=0;for(let i=third;i<np;i++){const up=i-third;d.people['p'+i].parents=[ids[(up-up%2+third)%third===0?0:(up-up%2)%third]];const a=Math.floor(R()*i),b=Math.floor(R()*i);E(d,'e'+(k++),'p'+i,'catholic','baptism',Y(1950+Math.floor(R()*60)),a===b?[['p'+a,'godmother']]:[['p'+a,'godmother'],['p'+b,'godfather']]);}
  return C.prune(d);}
function graph(d){const ids=Object.keys(d.people),rows=C.assignRows(d),us=C.units(d,ids,rows.rows),parents=[];ids.forEach(c=>d.people[c].parents.forEach(p=>parents.push({from:[p],to:c})));
  return{rows:rows.count,units:us.map(u=>({id:u.id,row:u.row,m:u.m.slice()})),threads:C.threads(d,{}).map(t=>({from:t.from,to:t.to})),parents};}
const now=()=>performance.now(),flat=o=>o.rows.map(l=>l.map(u=>u.id));
{const g=graph(family(60,3)),o=L.orderWeave(g,{budget:300,maxStarts:20,seed:7,now});
 const seen=o.rows.flat().filter(u=>!u.dummy).flatMap(u=>u.m);ok('every person once',seen.length===60&&new Set(seen).size===60);
 ok('households contiguous',o.rows.flat().filter(u=>!u.dummy).every(u=>{const s=g.units.find(x=>x.id===u.id);return s&&plain(s.m).sort().join()===plain(u.m).sort().join();}));
 ok('ordered not above random',o.weighted<=o.randomWeighted);
 const a=L.orderWeave(g,{budget:1e9,maxStarts:6,seed:7}),b=L.orderWeave(g,{budget:1e9,maxStarts:6,seed:7});ok('same seed same result',JSON.stringify(a.rows)===JSON.stringify(b.rows));}
{const d=family(150,5),o=L.orderWeave(graph(d),{budget:300,maxStarts:60,seed:7,now});E(d,'extra','p120','catholic','confirmation',Y(2000),[['p60','sponsor']]);
 const o2=L.orderWeave(graph(d),{budget:300,maxStarts:60,seed:7,start:flat(o),now});let same=0,all=0;
 o.rows.forEach((l,r)=>{const a=l.filter(u=>!u.dummy).map(u=>u.id),b=o2.rows[r].filter(u=>!u.dummy).map(u=>u.id);a.forEach((id,i)=>{all++;if(Math.abs(b.indexOf(id)-i)<=1)same++;});});
 ok('warm start keeps households in place ('+same+'/'+all+')',same/all>=0.85);}
{const items=[{a:0,b:10},{a:5,b:12},{a:20,b:30},{a:2,b:8}];L.packLanes(items,1);ok('no two overlap a lane',items.every(x=>items.every(y=>x===y||x.lane!==y.lane||x.b<y.a||y.b<x.a)));}

/* rows */
{const d=doc();P(d,'a',{partners:['b']});P(d,'b');P(d,'c',{parents:['a']});C.prune(d);let r=C.assignRows(d).rows;ok('partners share a row',r.a===r.b);ok('child below parent',r.c===r.a+1);
 d.people.c.row=1;P(d,'z',{parents:['a']});r=C.assignRows(d).rows;ok('nudge holds',r.c===r.z+1);
 d.people.c.row=null;d.people.a.parents=['c'];ok('loop refused',!!C.wouldLoop(d));}

/* walks */
{const d=doc();['a','b','c','x'].forEach(i=>P(d,i));E(d,'1','a','catholic','baptism',Y(1970),[['b','godmother']]);E(d,'2','b','catholic','confirmation',Y(1990),[['a','sponsor']]);E(d,'3','b','catholic','baptism',Y(1960),[['c','godfather']]);
 const w=C.walk(d,'a','up',9);ok('mutual sponsors end',w.kids.length===1&&w.kids[0].kids.some(k=>k.id==='a'&&k.seen&&!k.kids.length));
 const m=doc();['s','t','u'].forEach(i=>P(m,i));E(m,'1','s','muslim','ijazah',Y(2000),[['t','teacher']]);E(m,'2','t','muslim','ijazah',Y(1990),[['u','teacher']]);
 const c=C.walk(m,'s','up',9,'teach');ok('chain order',c.kids[0].id==='t'&&c.kids[0].kids[0].id==='u');
 const sp=C.shortestPath(d,'c','a');ok('shortest path',sp.length===2&&sp[0].who==='c');ok('no path',C.shortestPath(d,'a','x')===null);}

/* dates */
{ok('year text',C.dateText(Y(1969))==='1969');ok('exact text',C.dateText(C.makeDate('exact','1969-05-12'))==='12 May 1969');
 const ab=C.makeDate('about',1962);ok('about',ab.lo==='1960'&&ab.hi==='1964'&&C.dateText(ab)==='about 1962');
 const rg=C.makeDate('range',1960,1965);ok('range',C.dateText(rg)==='1960 to 1965');ok('unknown text',C.dateText(null)==='date not known');ok('no midpoint',!/1962/.test(C.dateText(rg)));
 ok('slider lo-1',C.sliderState(rg,1959)==='hidden');ok('slider lo',C.sliderState(rg,1960)==='maybe');ok('slider hi',C.sliderState(rg,1965)==='solid');ok('undated only at All',C.sliderState(null,2000)==='hidden'&&C.sliderState(null,null)==='solid');
 const l=C.lifeline({birth:Y(1950),death:null,status:'unknown'},[Y(1980)],2026);ok('unknown never runs to today',l.end<2026&&l.endKind==='fade');ok('living runs to today',C.lifeline({birth:null,status:'living'},[Y(1980)],2026).end===2026);
 ok('bad dates refused',C.makeDate('year','')===null&&C.cleanDate({lo:'x',kind:'year'})===null);}

/* notes */
{const ids=(d,e)=>C.notes(d,e).map(x=>x.id).join();
 const d=doc();P(d,'mum');P(d,'kid',{parents:['mum'],birth:Y(2000)});P(d,'g1');P(d,'g2');P(d,'g3');P(d,'late',{birth:Y(2010)});
 ok('parent sponsor',ids(d,E(d,'1','kid','catholic','baptism',Y(2000),[['mum','godmother']])).includes('parent'));
 ok('two same sex',ids(d,E(d,'1','kid','catholic','baptism',Y(2000),[['g1','godmother'],['g2','godmother']]))==='two');
 ok('three',ids(d,E(d,'1','kid','catholic','baptism',Y(2000),[['g1','godmother'],['g2','godfather'],['g3','godfather']]))==='two');
 ok('pair is fine',ids(d,E(d,'1','kid','catholic','baptism',Y(2000),[['g1','godmother'],['g2','godfather']]))==='');
 ok('second baptism',ids(d,E(d,'2','kid','lutheran','baptism',Y(2005),[['g1','sponsor']]))==='again');delete d.events['2'];
 ok('self refused',C.notes(d,E(d,'3','g1','catholic','confirmation',Y(2000),[['g1','sponsor']])).some(x=>x.block));delete d.events['3'];
 ok('before birth',ids(d,E(d,'3','kid','catholic','confirmation',Y(1990),[['g1','sponsor']]))==='years');
 ok('sponsor born after',ids(d,E(d,'3','kid','catholic','confirmation',Y(2005),[['late','sponsor']]))==='years');delete d.events['3'];
 ok('episcopal parents silent',ids(d,E(d,'1','kid','anglican','baptism',Y(2000),[['mum','godparent']]))==='');
 ok('orthodox several silent',ids(d,E(d,'1','kid','orthodox','baptism',Y(2000),[['g1','godparent'],['g2','godparent'],['g3','godparent']]))==='');
 P(d,'old',{birth:Y(1900),death:Y(1950)});ok('namesake who died silent',ids(d,E(d,'4','kid','jewish','namedfor',Y(2000),[['old','namesake']]))==='');
 E(d,'1','kid','catholic','baptism',Y(2000),[['g1','godmother']]);ok('confirmation offer',C.suggestSponsors(d,'kid').join()==='g1');}

/* traditions */
{const m=T.pack('muslim');ok('no sponsor or godparent wording',!/sponsor|godparent|godmother|godfather/i.test(JSON.stringify(m.ms)));
 const d=doc();['a','b','c','d'].forEach(i=>P(d,i));E(d,'1','a','catholic','baptism',null,[['b','godmother'],['c','officiant']]);E(d,'2','a','jewish','namedfor',null,[['d','namesake']]);
 const c=C.circle(d);ok('officiants and namesakes do not count',c.b===1&&c.c===0&&c.d===0);
 ok('officiants hidden by default',C.threads(d,{}).find(t=>t.ev==='1').from.join()==='b'&&C.threads(d,{officiants:true}).find(t=>t.ev==='1').from.length===2);
 ok('every group has a style',T.PACKS.every(p=>p.ms.every(x=>T.GROUPS[x.group])));}

/* sample */
{const d=D.sample(),c=Object.keys(d.people).length;ok('sample size '+c,c>=30&&c<=36);ok('two undated',C.threads(d,{}).filter(t=>!t.date).length===2);ok('sample households 5+',Object.keys(d.houses).length>=5);ok('sample has no loop',!C.wouldLoop(d));}

/* merge */
{const base=()=>{const d=doc();P(d,'a',{name:'Ana Ruiz',birth:Y(1970),updatedAt:5});P(d,'b',{name:'Bo Lee'});E(d,'1','a','catholic','baptism',Y(1970),[['b','godmother']]);d.updatedAt=5;return d;};
 let x=base(),y=plain(base());y.people.a.name='Ana R';y.people.a.updatedAt=9;ok('same id newer wins',C.mergeDocs(x,y,{}).doc.people.a.name==='Ana R');
 const other=(yr,id='z')=>{const d=doc();P(d,id,{name:'ana  r\u00fciz',birth:yr?Y(yr):null,updatedAt:3});E(d,'9'+id,id,'catholic','baptism',Y(1970),[]);return d;};
 ok('name plus year suggested',C.matchPeople(base(),other(1970)).length===1);ok('different years never',C.matchPeople(base(),other(1981)).length===0);
 const m=C.matchPeople(base(),other(null));ok('missing year needs a confirm',m.length===1&&Object.keys(C.mergeDocs(base(),other(null),{}).doc.people).length===3);
 const conf=C.mergeDocs(base(),other(null),{z:'a'});ok('confirmed merge combines',Object.keys(conf.doc.people).length===2&&Object.keys(conf.doc.events).length===1);
 x=base();x.tombs.b=Date.now()+1000;delete x.people.b;ok('tombstones hold',!C.mergeDocs(x,base(),{}).doc.people.b);
 const o=other(1970);o.events['9z'].date=Y(1975);const k=C.mergeDocs(base(),o,{z:'a'});ok('conflict kept',k.doc.events['1'].date.lo==='1970'&&k.check.length===1);
 const once=C.mergeDocs(base(),other(1970),{z:'a'}).doc,twice=C.mergeDocs(once,other(1970),{z:'a'});ok('merging twice changes nothing',JSON.stringify(twice.doc.people)===JSON.stringify(once.people)&&JSON.stringify(twice.doc.events)===JSON.stringify(once.events));
 const f=['q','r','s'].map(i=>{const d=base();P(d,i,{name:'N'+i,updatedAt:2});return d;});
 const names=o=>Object.values(o.people).map(p=>p.id+p.name).sort().join();
 const perms=[[0,1,2],[2,1,0],[1,0,2]].map(p=>names(C.mergeDocs(C.mergeDocs(f[p[0]],f[p[1]],{}).doc,f[p[2]],{}).doc));ok('any order same people',new Set(perms).size===1);}

/* import cleaning */
{const d=C.sanitize(JSON.parse('{"v":1,"name":"x","junk":1,"people":{"__proto__":{"name":"p"},"ok":{"name":"<img>","extra":2,"parents":["nobody"]}},"events":{"e":{"person":"nobody","roles":[]}}}'));
 ok('unknown keys and bad ids dropped',Object.keys(d.people).join()==='ok'&&d.people.ok.extra===undefined&&!d.people.ok.parents.length&&!Object.keys(d.events).length&&d.junk===undefined);
 let threw=false;try{C.sanitize({v:2});}catch(e){threw=true;}ok('other files refused',threw);
 const many={v:1,people:{}};for(let i=0;i<2001;i++)many.people['p'+i]={name:'n'};threw=false;try{C.sanitize(many);}catch(e){threw=true;}ok('2000 cap',threw);}

/* export privacy */
{const d=doc();d.name='Zyxname chart';d.houses.hhh={id:'hhh',label:'Zyxhouse',updatedAt:1};P(d,'zyxid1',{name:'Qwerta Vonnegal',house:'hhh',note:'Zyxnote',birth:C.makeDate('exact','1971-03-09')});P(d,'zyxid2',{name:'Ulric Thessaly'});
 const e=E(d,'zyxev','zyxid1','none','other',C.makeDate('exact','1980-07-21'),[['zyxid2','free'],[null,'free','Zyxgroup']]);e.label='Zyxlabel';e.place='Zyxplace';e.note='Zyxnote2';e.roles[0].label='Zyxrole';
 for(const mode of ['hidden','initials']){const s=JSON.stringify(C.exportDoc(d,mode));ok(mode+' export leaks nothing',!/Zyx|zyx|Qwerta|Vonnegal|Ulric|Thessaly|03-09|07-21/.test(s));ok(mode+' export reopens',Object.keys(C.sanitize(JSON.parse(s)).people).length===2);}}

console.log((n-bad)+' of '+n+' passed');process.exit(bad?1:0);
