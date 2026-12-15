const names = ['Sales','Marketing','Engineering','Customer Success','Operations','People'];
const ids = ['D10','D20','D30','D40','D50','D60'];
const months = [
  {name:'November 2026', actual:[218,202,406,169,132,121], plan:[200,230,400,175,130,125], pulls:[1,0,2,3,4,5]},
  {name:'December 2026', actual:[240,227,401,183,132,118], plan:[235,225,410,180,125,125], pulls:[0,1,2,3,5,4]}
];
const app = document.querySelector('#app');
const modal = document.querySelector('#modal');
const money = n => '$' + (Math.abs(n)*1000).toLocaleString('en-US');
const direction = n => n>0?'over':n<0?'under':'on plan';
const color = n => n>0?'bad':n<0?'good':'';
const total = list => list.reduce((sum,x)=>sum+x,0);
const result = n => n===0?'On budget':money(n)+' '+direction(n);
const storeKey = 'relayReviewV1';
const fresh = () => months.map(m=>({pulls:[...m.pulls],log:[],approved:false}));
let data = fresh();
let storageAvailable=true;
try {
  const stored = localStorage.getItem(storeKey);
  if(stored){
    try{
      const reviews=JSON.parse(stored);
      if(Array.isArray(reviews)&&reviews.length===months.length&&reviews.every((review,k)=>
        Array.isArray(review?.log)&&Array.isArray(review.pulls)&&review.pulls.length===names.length&&
        review.pulls.every((owner,i)=>owner===i||owner===months[k].pulls[i])&&
        typeof review.approved==='boolean'&&review.log.every(entry=>entry&&
          Number.isFinite(entry.time)&&(entry.index===null||
            Number.isInteger(entry.index)&&entry.index>=0&&entry.index<names.length))&&
        (!review.approved||review.log.at(-1)?.index===null)
      ))data=reviews;
    }catch{
      // A malformed record starts fresh. Storage itself can still be used.
    }
  }
}catch{storageAvailable=false}
let period=0, page='review', selected=0, issuesOnly=false, timeout;
let trace=false, reconciled=false, preview=false, demoMode=false, savedReview;
let detailVersion='';
const eventCost = 10;
selected=snapshot().rows.find(r=>r.flagged)?.i??0;
const current = () => data[period];
function snapshot(k=period, s=data[k]) {
  const m=months[k];
  const register=names.map((name,i)=>[ids[i], name, m.actual[i], m.plan[i]]);
  const links=s.pulls.map((pull,i)=>[ids[i],ids[pull]]);
  const rows=reviewLinks(register,links).map((row,i)=>({
    i,name:row.department,pull:s.pulls[i],actual:row.actual,budget:row.before,target:row.plan,
    variance:row.oldVariance,correct:row.newVariance,flagged:row.change,fixed:!row.change && m.pulls[i]!==i
  }));
  const gap=total(rows.map(r=>r.budget))-total(m.plan);
  const errors=rows.filter(r=>r.flagged).length;
  return {rows,errors,gap,reportBudget:total(rows.map(r=>r.budget)),ready:errors===0 && gap===0};
}
function persist(){
  try{localStorage.setItem(storeKey, JSON.stringify(data))}catch{storageAvailable=false}
}
function toast(message){
  const node=document.querySelector('#notice');
  node.textContent=message;
  node.classList.add('show');
  clearTimeout(timeout);
  timeout=setTimeout(()=>node.classList.remove('show'),3000);
}
function logPage(){
  const initial=months.map((_,k)=>snapshot(k,{pulls:months[k].pulls}));
  const rows=data.flatMap((s,k)=>s.log.map(e=>({k,index:e.index,time:e.time}))).sort((a,b)=>b.time-a.time);
  return `<div class="history-head"><div><h1>Change log</h1><p>Corrections and approvals saved in this browser.</p></div><button data-act="back">Return to review</button></div>
    <div class="card table">${rows.length?`<table class="log"><thead><tr><th>Time</th><th>Period</th><th>Report</th><th>Decision</th><th>Variance before</th><th>Variance after</th></tr></thead>
    <tbody>${rows.map(e=>{const m=months[e.k],i=e.index;return `<tr><td>${new Date(e.time).toLocaleString()}</td><td>${m.name}</td><td>${i===null?'All departments':names[i]}</td><td>${i===null?'Approved set':'Budget link changed from '+ids[m.pulls[i]]+' to '+ids[i]}</td><td>${i===null?'':result(initial[e.k].rows[i].variance)}</td><td>${i===null?'':result(initial[e.k].rows[i].correct)}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">Review a flagged budget link to record your first correction.</div>'}</div>`;
}
function show(title,body,action='',label=''){
  modal.innerHTML=`<h2 id="modalTitle">${title}</h2>${body}<div class="row"><button data-act="close">${action?'Cancel':'Close'}</button>${action?`<button class="primary" data-act="${action}">${label}</button>`:''}</div>`;
  modal.showModal();
}
function showSources(){
  const info=snapshot();
  show('Source comparison',`<p>${months[period].name} · Company ledger and approved plan compared with the budget link in each copied report. This view is for finance reviewers.</p><div class="table"><table><thead><tr><th>Owner</th><th>Ledger</th><th>Plan v3</th><th>Report link</th></tr></thead><tbody>${info.rows.map(r=>`<tr><td>${r.name} · ${ids[r.i]}</td><td>${money(r.actual)}</td><td>${money(r.target)}</td><td class="${r.flagged?'bad':'good'}">${ids[r.pull]} · ${money(r.budget)}</td></tr>`).join('')}<tr><td><b>Company</b></td><td>${money(total(months[period].actual))}</td><td>${money(total(months[period].plan))}</td><td>${money(total(info.rows.map(r=>r.budget)))}</td></tr></tbody></table></div><p>Each report takes actuals from its owner’s ledger. Only the budget links vary in this sample.</p>`);
}
function showFix(){
  const r=snapshot().rows[selected];
  if(!r.flagged)return;
  show('Correct the '+r.name+' report?',comparison(r),'confirm','Apply correction');
}
function exportLog(){
  const info=snapshot(), m=months[period];
  if(!info.ready || !current().approved)return;
  const original=snapshot(period,{pulls:m.pulls});
  const lines=['Relay | Finance review record',m.name,'Approved '+new Date(current().log.at(-1).time).toISOString(),''];
  info.rows.forEach(r=>{
    lines.push(r.name+' ('+ids[r.i]+') | Actual '+money(r.actual)+' | Budget '+money(r.target)+' | '+result(r.correct));
    if(r.fixed)lines.push('Budget source corrected from '+ids[m.pulls[r.i]]+' to '+ids[r.i]+'. Prior result: '+result(original.rows[r.i].variance)+'.');
  });
  lines.push('','Company variance: '+result(total(m.actual)-total(m.plan))+'. All department links matched.');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'}));
  a.download='Relay_'+m.name.replace(' ','_')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

const ui = {
  review: document.querySelector('#review'),
  history: document.querySelector('#history'),
  storage: document.querySelector('#storage'),
  period: document.querySelector('#period'),
  detail: document.querySelector('#detail'),
  home: document.querySelector('#detail-home'),
  table: document.querySelector('.report tbody'),
  all: document.querySelector('[data-act=all]'),
  issues: document.querySelector('[data-act=issues]'),
  totals: document.querySelector('[data-act=totals]'),
  links: document.querySelector('#link-status'),
  reconciliation: document.querySelector('#reconciliation'),
  action: document.querySelector('#review-action'),
  options: document.querySelector('#options')
};
const narrow = matchMedia('(max-width: 680px)');
const icons = {
  check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>',
  warning: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 15 14H1Z M8 6v3m0 2v1"/></svg>',
  chevron: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>'
};

ui.period.innerHTML = months.map((month, index) => `<option value="${index}">${month.name}</option>`).join('');
const reportRows = names.map((name,i)=>{
  const row=document.createElement('tr');
  row.dataset.select=i;
  row.innerHTML=`<th scope="row"><button data-act="select" data-index="${i}">${name}</button></th>
    <td class="numeric amount"></td><td class="numeric amount"></td>
    <td><button class="source" data-act="source" data-index="${i}" aria-controls="detail"></button></td>
    <td class="numeric variance"></td>`;
  ui.table.append(row);
  return row;
});
// Move the same inspector into the active row's companion cell on phones.
const phoneRow = document.createElement('tr');
phoneRow.className='phone-detail';
phoneRow.innerHTML='<td colspan="5"></td>';

function placeDetail(){
  if(narrow.matches){
    const row=reportRows[selected];
    if(row.nextElementSibling!==phoneRow)row.after(phoneRow);
    if(ui.detail.parentElement!==phoneRow.firstChild)phoneRow.firstChild.append(ui.detail);
  }else{
    if(ui.detail.parentElement!==ui.home)ui.home.append(ui.detail);
    phoneRow.remove();
  }
}

function sourceCell(r){
  return `${names[r.pull]} <small>${ids[r.pull]}</small>`;
}

function comparison(r){
  return `<article class="comparison">
    <h3>${r.name}</h3>
    <div class="compare">
      <div><span>Reported</span><b>${sourceCell(r)}</b><b>${money(r.budget)}</b><b class="${color(r.variance)}">${result(r.variance)}</b></div>
      <div><span>Proposed</span><b>${r.name} <small>${ids[r.i]}</small></b><b>${money(r.target)}</b><strong class="${color(r.correct)}">${result(r.correct)}</strong></div>
    </div>
    <p>Expenses <b>${money(r.actual)}</b> unchanged</p>
  </article>`;
}

function eventNote(r){
  if(period!==0 || r.i!==0)return '';
  const position=r.variance<0
    ? `The report shows ${money(r.variance)} available.`
    : `Sales is ${result(r.variance)} before the event.`;
  return `<div class="event"><b>${money(eventCost)} event · Decision pending</b><p>${position} The event remains outside the ledger.</p></div>`;
}

function reportDetail(r,info){
  const original=snapshot(period,{pulls:months[period].pulls}).rows[r.i];
  const headline=r.flagged?`Budget linked to ${names[r.pull]}`:r.fixed?`Budget now linked to ${r.name}`:`Budget linked to ${r.name}`;
  const issuePosition=info.rows.filter(row=>row.flagged).indexOf(r)+1;
  return `<div class="detail-title"><h2 tabindex="-1">${r.name}</h2><span>${r.flagged?`${issuePosition} of ${info.errors}`:r.fixed?'Corrected':'Matched'}</span></div>
    <p class="mismatch">${headline}</p>
    <div class="impact">
      <div><span>${r.fixed?'Before correction':'Reported'}</span><b class="${color(original.variance)}">${result(r.fixed?original.variance:r.variance)}</b></div>
      <div><span>${r.flagged?'Proposed':r.fixed?'Corrected':'Approved budget'}</span><strong class="${color(r.correct)}">${result(r.correct)}</strong></div>
    </div>
    <dl class="facts">
      <div><dt>Budget</dt><dd>${r.flagged||r.fixed?`${money(original.budget)} <span aria-hidden="true">→</span> ` : ''}${money(r.target)}</dd></div>
      <div><dt>Expenses</dt><dd>${money(r.actual)} <small>unchanged</small></dd></div>
    </dl>
    ${trace?`<section class="source-trace" aria-label="Budget source details">
      <div class="compare"><div><span>Linked budget</span><b>${sourceCell(r)}</b><b>${money(r.budget)}</b></div>
      <div><span>Approved budget</span><b>${r.name} <small>${ids[r.i]}</small></b><b>${money(r.target)}</b></div></div>
      <p>Approved Plan v3 · Report budget cell D8. The owner check compares department IDs, including when budget amounts are equal.</p></section>`:''}
    ${!info.errors?`<p class="approval">${current().approved?'Approval recorded':'Report approval pending'}${r.fixed?' · Company budget unchanged':''}</p>`:''}
    ${eventNote(r)}
    <div class="detail-actions">
      ${r.flagged?'<button data-act="fix">Review '+r.name+' correction</button>':info.errors?'<button data-act="next">Review next issue</button>':''}
      <button class="phone-back" data-act="sheet">Back to row</button>
    </div>`;
}

function batchDetail(info){
  return `<div class="detail-title"><h2 tabindex="-1">Preview corrections</h2></div>
    ${info.rows.filter(r=>r.flagged).map(comparison).join('')}
    <div class="detail-actions"><button data-act="cancelBatch">Cancel</button><button class="primary" data-act="applyBatch">Apply ${info.errors} ${info.errors===1?'correction':'corrections'}</button></div>`;
}

function reconciliationDetails(info){
  const mismatches=info.rows.filter(r=>r.flagged);
  return `<dl class="facts totals-detail">
    <div><dt>Report budgets</dt><dd>${money(info.reportBudget)}</dd></div>
    <div><dt>Approved plan</dt><dd>${money(total(months[period].plan))}</dd></div>
    <div><dt>Expenses</dt><dd>${money(total(months[period].actual))}</dd></div>
    <div><dt>Budget gap</dt><dd>${info.gap?`${money(info.gap)} ${info.gap<0?'shortfall':'excess'}`:money(0)}</dd></div>
    </dl>
    ${mismatches.length?`<p>${mismatches.map(r=>`${r.name} → ${names[r.pull]}`).join(' · ')}</p>` : ''}
    <p>${mismatches.length&&!info.gap?'The swapped links cancel in the company total. ':''}Ownership is checked separately against the approved department IDs.</p>`;
}

function render(){
  const inReview=page==='review';
  document.querySelectorAll('nav button').forEach(button=>{
    if(button.dataset.page===page)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  ui.storage.hidden=storageAvailable;
  ui.options.hidden=demoMode;
  ui.review.hidden=!inReview;
  ui.history.hidden=inReview;
  if(!inReview){
    ui.history.innerHTML=logPage();
    return;
  }
  const info=snapshot(), active=info.rows[selected];
  ui.period.value=period;
  ui.all.textContent=`All ${info.rows.length}`;
  ui.all.setAttribute('aria-pressed',!issuesOnly);
  ui.issues.textContent=`Issues ${info.errors}`;
  ui.issues.setAttribute('aria-pressed',issuesOnly);
  ui.issues.disabled=!info.errors;
  ui.totals.innerHTML=`${info.gap?icons.warning:icons.check}<span>${info.gap?'Company budgets differ':'Company totals match'}</span>${icons.chevron}`;
  ui.totals.setAttribute('aria-expanded',reconciled);
  ui.links.innerHTML=info.errors?`${icons.warning}<span>${info.errors} budget ${info.errors===1?'link needs':'links need'} review</span>`:`${icons.check}<span>${info.rows.length}/${info.rows.length} matched</span>`;
  ui.links.classList.toggle('warning',Boolean(info.errors));
  ui.reconciliation.inert=!reconciled;
  ui.reconciliation.classList.toggle('open',reconciled);
  if(reconciled)ui.reconciliation.querySelector('.reconciliation-body').innerHTML=reconciliationDetails(info);
  ui.action.dataset.act=current().approved?'export':info.ready?'approve':'batch';
  ui.action.textContent=current().approved?'Download review log':info.ready?'Approve report set':`Preview ${info.errors} ${info.errors===1?'fix':'fixes'}`;
  ui.action.disabled=demoMode&&(info.ready||preview);
  ui.action.setAttribute('aria-controls','detail');
  for(const r of info.rows){
    const row=reportRows[r.i], chosen=r.i===selected;
    const source=row.querySelector('[data-act=source]');
    row.hidden=issuesOnly&&!r.flagged;
    row.classList.toggle('selected',chosen);
    row.querySelector('[data-act=select]').setAttribute('aria-pressed',chosen);
    row.cells[1].textContent=money(r.actual);
    row.cells[2].textContent=money(r.budget);
    source.classList.toggle('warning',r.flagged);
    source.innerHTML=`${r.flagged?icons.warning:''}${names[r.pull]}`;
    source.setAttribute('aria-label',`${r.name} linked source: ${names[r.pull]}${r.flagged?', incorrect owner':''}`);
    source.setAttribute('aria-expanded',chosen&&trace&&!preview);
    row.cells[4].textContent=result(r.variance);
  }
  placeDetail();
  const version=JSON.stringify([period,selected,trace,preview,current().pulls,current().approved]);
  if(version!==detailVersion){
    const alreadyRendered=Boolean(detailVersion);
    detailVersion=version;
    ui.detail.innerHTML=preview?batchDetail(info):reportDetail(active,info);
    if(alreadyRendered&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      ui.detail.animate([{opacity:.88},{opacity:1}],{duration:160,easing:'ease-out'});
    }
  }
}

function focusHeading(node){
  if(!node)return;
  node.tabIndex=-1;
  node.focus();
}

function focusDetail(){
  if(typeof guideActivating==='function'&&guideActivating())return;
  focusHeading(ui.detail.querySelector('h2'));
}

function changeMonth(k){
  period=k;
  selected=snapshot().rows.find(r=>r.flagged)?.i??0;
  issuesOnly=trace=reconciled=preview=false;
  render();
}

function go(to){
  if(demoMode)exitDemo();
  page=to;
  render();
  window.scrollTo(0,0);
  focusHeading(app.querySelector(`#${to} h1`));
}

function recordCorrections(indices){
  const session=current();
  if(session.approved)return;
  const time=Date.now();
  for(const index of indices){
    if(session.pulls[index]===index)continue;
    session.pulls[index]=index;
    if(!demoMode)session.log.push({index,time});
  }
  issuesOnly=trace=reconciled=preview=false;
  if(!demoMode)persist();
  render();
  focusDetail();
}

function approve(){
  if(demoMode||!snapshot().ready||current().approved)return;
  current().approved=true;
  current().log.push({index:null,time:Date.now()});
  persist();
  render();
  ui.action.focus();
  toast('Approval saved in this browser.');
}

function beginDemo(){
  if(demoMode)return;
  // Keep the saved object graph intact. All shared review actions see the
  // disposable graph until Exit or Practice restores the original reference.
  savedReview={data,period,page,selected,issuesOnly,trace,reconciled,preview,x:scrollX,y:scrollY};
  demoMode=true;
  document.body.dataset.demoActive='';
  if(modal.open)modal.close();
  ui.options.open=false;
  data=fresh();
  page='review';
  changeMonth(0);
  window.scrollTo(0,0);
}

function endDemo({practice=false}={}){
  if(!demoMode)return;
  if(modal.open)modal.close();
  const saved=savedReview;
  savedReview=undefined;
  ({data,period,page,selected,issuesOnly,trace,reconciled,preview}=saved);
  demoMode=false;
  delete document.body.dataset.demoActive;
  if(practice){
    page='review';
    changeMonth(0);
    window.scrollTo(0,0);
  }else{
    render();
    window.scrollTo(saved.x,saved.y);
  }
}

function demoState(){
  const {errors,gap}=snapshot();
  return {page,period,selected,issuesOnly,trace,reconciled,preview,errors,gap,
    approved:current().approved,modal:modal.open,pulls:[...current().pulls]};
}

narrow.addEventListener('change',placeDetail);
ui.period.addEventListener('change',()=>changeMonth(Number(ui.period.value)));
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(button?.dataset.page){
    go(button.dataset.page);
    return;
  }
  const action=button?.dataset.act;
  const row=event.target.closest('[data-select]');
  if(!action&&!row)return;
  if(button?.closest('#modal'))modal.close();
  switch(action){
    case undefined:
    case 'select':
      selected=Number(button?.dataset.index??row.dataset.select);
      trace=preview=false;
      render();
      focusDetail();
      break;
    case 'source': {
      const index=Number(button.dataset.index);
      trace=!(selected===index&&trace&&!preview);
      selected=index;
      preview=false;
      render();
      break;
    }
    case 'totals':
      reconciled=!reconciled;
      render();
      break;
    case 'batch':
      if(!snapshot().errors)return;
      preview=true;
      reconciled=trace=false;
      render();
      focusDetail();
      break;
    case 'cancelBatch':
      preview=false;
      render();
      ui.action.focus();
      break;
    case 'applyBatch':
      if(preview)recordCorrections(snapshot().rows.filter(r=>r.flagged).map(r=>r.i));
      break;
    case 'all':
      issuesOnly=false;
      render();
      break;
    case 'issues':
      if(!snapshot().errors)return;
      issuesOnly=true;
      if(!snapshot().rows[selected].flagged)selected=snapshot().rows.find(r=>r.flagged).i;
      render();
      break;
    case 'sheet':
      reportRows[selected].querySelector('[data-act=select]').focus();
      break;
    case 'sources': showSources(); break;
    case 'fix': showFix(); break;
    case 'confirm': recordCorrections([selected]); break;
    case 'next':
      selected=snapshot().rows.find(r=>r.flagged).i;
      trace=false;
      render();
      focusDetail();
      break;
    case 'approve':
      if(!demoMode&&snapshot().ready&&!current().approved){
        show('Approve all six reports?','<p>All department IDs and company budgets match. This approval records the report review in this browser.</p>','finish','Record approval');
      }
      break;
    case 'finish': approve(); break;
    case 'export': if(!demoMode)exportLog(); break;
    case 'reset':
      ui.options.open=false;
      if(!demoMode)show('Reset both months?','<p>This clears your saved sample corrections and approvals, then reopens November.</p>','restart','Reset saved sample');
      break;
    case 'restart':
      if(!demoMode){
        data=fresh();
        persist();
        page='review';
        changeMonth(0);
        window.scrollTo(0,0);
        focusHeading(ui.review.querySelector('h1'));
      }
      break;
    case 'back': go('review'); break;
  }
});

document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!demoMode&&!modal.open&&page==='review'&&preview){
    event.preventDefault();
    ui.detail.querySelector('[data-act=cancelBatch]').click();
  }
});

render();
