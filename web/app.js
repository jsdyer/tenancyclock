'use strict';
const $=id=>document.getElementById(id);
const put=(id,value)=>$(id).textContent=value;
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n};
const num=n=>n.toLocaleString('en-CA');
const month=s=>new Date(s+'-01T12:00:00Z').toLocaleDateString('en-CA',{month:'short',year:'numeric',timeZone:'UTC'});
const quarter=s=>({1:'Jan–Mar',4:'Apr–Jun',7:'Jul–Sep',10:'Oct–Dec'})[+s.slice(-2)]+' '+s.slice(0,4);
const days=v=>v==null?'—':v.toFixed(1);
const pct=v=>v==null?'—':v>0&&v<.01?'<0.01%':num(+v.toFixed(2))+'%';
const forms={
 L1:'Unpaid rent with eviction sought',L9:'Collect unpaid rent only',T6:'Maintenance and repairs',T2:'Tenant rights',T1:'Money a landlord collected or kept',T5:'Termination notice in bad faith',L2:'Other eviction or money claims',L4:'Breach of an order or settlement',L5:'Above-guideline rent increase',L10:'Money owed by a former tenant'
};
const brief={L1:'Rent and eviction',L9:'Unpaid rent only',T6:'Repairs',T2:'Tenant rights',T1:'Money collected',T5:'Bad faith notice',L2:'Other landlord claims',L4:'Order breach',L5:'Rent increase',L10:'Former tenant debt'};
const names=Object.keys(forms),quarters=[...new Set(LTB.hearing.map(r=>r.quarter_start))].sort();
const point=(q,c)=>LTB.hearing.find(r=>r.quarter_start===q&&r.form===c);
const options=(id,pairs)=>$(id).replaceChildren(...pairs.map(([k,v])=>new Option(v,k)));
const selected=()=>[$('pick').value,$('other').value];
options('when',[...quarters].reverse().map(q=>[q,quarter(q)]));
for(const id of ['pick','other'])options(id,names.map(k=>[k,k+' · '+brief[k]]));
$('pick').value='T6';$('other').value='L1';
options('code',Object.keys(LTB.orders[0]).filter(k=>k!=='month').map(k=>[k,k==='total'?'All catalogue rows':k==='Other'?'Other codes and combinations':k+' · '+brief[k]]));
$('code').value='L1';
function bar(where,label,value,width,action,active){
 const b=el(action?'button':'div',''), track=el('span',''), fill=el('i','');
 track.className='meter';fill.style.width=width+'%';track.append(fill);
 if(action){b.onclick=action;b.setAttribute('aria-pressed',active)}
 else b.className='barrow';
 b.append(el('span',label),track,el('b',value));$(where).append(b);
}
function panel(form,q){
 const r=point(q,form),n=el('div',''),title=el('h3',form+' · '+forms[form]);
 n.append(title);
 if(!r){n.append(el('p','No separate figure for this quarter.'));return n}
 const d=el('strong',days(r.mean_days));d.className='number';
 const hint=el('p',r.within_standard_pct==null?'No share reported for the '+r.standard_business_days+'-business-day standard.':pct(r.within_standard_pct)+' within the '+r.standard_business_days+'-business-day standard.');
 n.append(d,el('small','days on average'),hint);
 return n;
}
function draw(){
 const q=$('when').value,i=quarters.indexOf(q),measure=$('unit').value,keys=selected();
 const vals=keys.map(k=>quarters.map(t=>point(t,k)?.[measure]));
 const W=Math.max(300,$('plot').clientWidth),H=W<500?240:270,y0=H-34,x0=40;
 const step=(W-x0-4)/quarters.length,x=j=>x0+(j+.5)*step;
 const peak=Math.max(0,...vals.flat().filter(v=>v!=null));
 const max=measure==='mean_days'?Math.max(50,Math.ceil(peak/50)*50):Math.min(100,Math.max(1,Math.ceil(peak/5)*5));
 const y=n=>y0-(y0-18)*n/max;
 const svg=(kind,attrs,s='')=>{const t=document.createElementNS('http://www.w3.org/2000/svg',kind);for(const [a,b]of Object.entries(attrs))t.setAttribute(a,b);t.textContent=s;return t};
 const chart=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'group','aria-label':$('plotTitle').textContent});
 for(let j=0;j<=4;j++){
  const v=max*j/4;
  chart.append(svg('line',{x1:x0,x2:W,y1:y(v),y2:y(v),stroke:'#ccd0e9'}),svg('text',{x:x0-6,y:y(v)+5,'text-anchor':'end'},String(+v.toFixed(2))));
 }
 chart.append(svg('rect',{x:x(i)-step*.47,y:10,width:step*.94,height:y0-10,fill:'#bbbaf066',rx:5}));
 const markers=[];
 for(const [idx,series]of vals.entries()){
  const colour=idx?'#a33815':'#423abc';
  let line='';
  series.forEach((v,j)=>{
   if(v==null)return;
   line+=(series[j-1]==null?'M':'L')+x(j)+','+y(v)+' ';
   const t=j===i?5:3.6;
   const shape=idx?svg('rect',{x:x(j)-t,y:y(v)-t,width:t*2,height:t*2}):svg('circle',{cx:x(j),cy:y(v),r:t});
   shape.setAttribute('stroke',colour);shape.setAttribute('fill',idx?'white':colour);shape.setAttribute('stroke-width',2);
   markers.push(shape);
  });
  chart.append(svg('path',{d:line,stroke:colour,fill:'none','stroke-width':2.5,'stroke-dasharray':idx?'5 3':'none'}));
 }
 chart.append(...markers);
 quarters.forEach((date,j)=>{
  if(date.endsWith('01')&&x(j)<W-17&&(W>500||j%8===0))chart.append(svg('text',{x:x(j),y:H-8,'text-anchor':'middle'},date.slice(0,4)));
  let label=quarter(date)+' · '+keys.map((k,l)=>k+' '+(measure==='mean_days'?days(vals[l][j])+' days':pct(vals[l][j]))).join(' · ');
  const zone=svg('rect',{x:x(j)-step*.5,y:5,width:step,height:y0-5,role:'button','aria-label':label,'aria-pressed':j===i,tabindex:0});
  zone.append(svg('title',{},label));
  zone.onclick=()=>{$('when').value=date;render()};
  zone.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();zone.onclick();$('plot').querySelectorAll('[role=button]')[j].focus()}};
  chart.append(zone);
 });
 $('plot').replaceChildren(chart);
}
function render(){
 const q=$('when').value,idx=quarters.indexOf(q),keys=selected();
 $('result').replaceChildren(...keys.map(k=>panel(k,q)));
 const [a,b]=keys.map(k=>point(q,k));
 let message='A comparison needs a reported average for each issue.';
 if(a&&b){
  const diff=a.mean_days-b.mean_days;
  message=Math.abs(diff)<.05?'The two averages differ by less than 0.05 day.':(diff>0?a.form:b.form)+' took '+days(Math.abs(diff))+' more days on average than '+(diff>0?b.form:a.form)+'.';
 }
 put('gap',quarter(q)+' · '+message);
 $('prev').disabled=idx===0;$('next').disabled=idx===quarters.length-1;
 put('date',quarter(q));
 put('plotTitle',$('unit').value==='mean_days'?'Average days to first hearing':'Share within the service standard (%)');
 put('plotNote',quarter(quarters[0])+' to '+quarter(quarters.at(-1))+'. Choose a quarter on the chart to read its values. A gap means the figure is unavailable.');
 $('legend').replaceChildren();
 keys.forEach((k,i)=>{
  const link=$(i?'linkB':'linkA');
  link.href=LTB.reports[q+'-'+(['L1','L9'].includes(k)?25:30)]; link.textContent=k+' (Excel)';
  const t=el('span',k+' · '+forms[k]),dot=el('i','');dot.className=i?'dot accent':'dot';t.prepend(dot);$('legend').append(t);
 });
 draw();
 put('formsNote',quarter(q)+' · provincial average days to first hearing, longest first.');
 const available=names.map(k=>point(q,k)).filter(Boolean).sort((a,b)=>b.mean_days-a.mean_days);
 $('forms').replaceChildren();
 for(const {form,mean_days}of available){
  bar('forms',form+' · '+forms[form],days(mean_days)+' days',100*mean_days/Math.max(1,available[0].mean_days),()=>{
   $('pick').value=form;different('pick');render();$('pick').focus();$('title').scrollIntoView();
  },keys[0]===form);
 }
}
function different(id){
 if($('pick').value===$('other').value)$(id==='pick'?'other':'pick').value=$(id).value==='L1'?'T6':'L1';
}
function showOrders(){
 const rows=LTB.orders,k=$('code').value,share=$('op').value==='pct';
 const n=rows.reduce((t,r)=>t+r[k],0),all=rows.reduce((t,r)=>t+r.total,0);
 const period=month(rows[0].month)+' – '+month(rows.at(-1).month);
 put('summary',period+' · '+(k==='total'?num(all)+' catalogue rows.':num(n)+' of '+num(all)+' rows ('+pct(100*n/all)+') '+(k==='Other'?'had combinations or other codes.':'were coded '+k+' alone.')));
 const max=Math.max(1,...rows.map(r=>r[k]));
 $('orders').replaceChildren();
 for(const r of rows){
  const p=100*r[k]/r.total;
  bar('orders',month(r.month),share?pct(p):num(r[k]),share?p:100*r[k]/max);
 }
 put('catalogue','The bilingual header calls the field Order Date. An embedded header uses Received Date. Treat the monthly grouping as provisional. Excluded embedded headers · '+LTB.headers+'. Rows outside the file year · '+LTB.exclusions+'.');
}
for(const id of ['pick','other','when','unit'])$(id).onchange=()=>{different(id);render()};
for(const id of ['code','op'])$(id).onchange=showOrders;
$('prev').onclick=()=>{$('when').selectedIndex++;render()};
$('next').onclick=()=>{$('when').selectedIndex--;render()};
put('fresh','Checked '+LTB.checked.slice(0,10)+' UTC. The catalogue and hearing workbooks update on separate schedules.');
render();showOrders();window.addEventListener('resize',draw);
