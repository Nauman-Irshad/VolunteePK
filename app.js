import * as storage from './store.js';
import {icon,fields,symbol} from './icons.js';

const $ = id => document.getElementById(id);
const modal = $('modal');
const pages = ['explore','saved','tracker','learn'];
const emptyFilters = {level:'', time:'', kind:''};
let filters = {...emptyFilters};
let catalogue = [], applications = [], bookmarks = [];
let field = 'All', limit = 10, noticeTimeout, countdown;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gsb-personal-v1') : null;

// Every interpolated record or input is plain text, including imported backups.
function esc(value) {
  return String(value??'').replace(/[&<>"']/g,char=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[char]);
}
function option(value,label,selected) {
  return `<option value="${esc(value)}"${value===selected?' selected':''}>${esc(label)}</option>`;
}
function choices(options,current) {
  return options.map(x=>option(x,x,current)).join('');
}
function link(url,label,css='plain') {
  return `<a class="${css}" href="${esc(storage.safeLink(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}
function actionButton(action,glyph,label,css='') {
  return `<button type="button" class="icon-button ${css}" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}">${icon(glyph,20)}</button>`;
}
function showToast(message) {
  clearTimeout(noticeTimeout);
  $('toast').textContent=message;
  $('toast').hidden=false;
  noticeTimeout=setTimeout(()=>{$('toast').hidden=true;},3300);
}
function statusMessage(text) {
  if (!modal.open) return showToast(text);
  $('dialogWarning').textContent=text;
  $('dialogWarning').hidden=false;
  $('dialogWarning').scrollIntoView({block:'nearest'});
}
function failure() {
  statusMessage('Could not save changes. Check browser storage and free space, then retry.');
}
function openDialog(title,body) {
  modal.innerHTML=`<div class="modal-head"><h2 id="dialogTitle" tabindex="-1">${esc(title)}</h2>
    ${actionButton('close','x','Close')}</div>${body}<p role="alert" id="dialogWarning" hidden class="warning"></p>`;
  if (!modal.open) modal.showModal();
  $('dialogTitle').focus({preventScroll:true});
  modal.scrollTop=0;
}
modal.addEventListener('click',event=>{
  if(event.target!==modal)return;
  const rect=modal.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) modal.close();
});
function confirmAction(title,question,button,fn) {
  openDialog(title,`<p>${esc(question)}</p><div class="dialog-footer">
    <button class="outline" data-action="close">Cancel</button><button id="confirm" class="primary danger">${esc(button)}</button></div>`);
  $('confirm').onclick=fn;
}
function none(glyph,title,text,action,label) {
  return `<article class="empty"><span class="symbol mint">${icon(glyph,28)}</span>
    <h2>${esc(title)}</h2><p>${esc(text)}</p>
    <button class="outline" data-action="${action}">${esc(label)}</button></article>`;
}
const isSaved = id => bookmarks.some(obj=>obj.id===id);
const currentPage = () => {
  const name=location.hash.slice(1);
  if(name==='roles') return 'explore';
  return pages.includes(name) ? name : 'explore';
};
const findProject = id => catalogue.find(obj=>obj.id===id);
const findApp = id => applications.find(obj=>obj.id===id);
const projectKey = id=>'role-'+id;
const projectForApp = app => app.id.startsWith('role-')?findProject(app.id.slice(5)):null;

function navigate() {
  if(modal.open) modal.close();
  const page=currentPage();
  for(const id of pages) $(id).hidden=page!==id;
  document.querySelectorAll('nav a,.saved-link').forEach(el=>{
    if(el.hash==='#'+page) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  });
  document.title=({explore:'Remote volunteering',saved:'Saved opportunities',tracker:'My applications',learn:'Student resources'})[page]+' | Free Pak Volunteer';
  if(page!=='learn') stopTimer();
  if(page==='tracker') renderTracker();
  if(page==='saved') renderSaved();
  window.scrollTo(0,0);
  if(location.hash==='#roles') $('results').scrollIntoView();
}

function bookmarkButton(role) {
  const active=isSaved(role.id);
  const text=(active?'Remove bookmark for ':'Save ')+role.title;
  return `<button type="button" class="icon-button bookmark" data-action="bookmark" data-id="${esc(role.id)}"
    title="${esc(text)}" aria-pressed="${active}" aria-label="${esc(text)}">${icon('bookmark',21)}</button>`;
}
function tags(role) {
  const colour=fields[role.area]?.[1] || 'mint';
  return `<div class="tags">${role.skills.map(name=>`<span class="tag ${colour}">${esc(name)}</span>`).join('')}
   ${role.kind==='Directory'?'<span class="tag neutral">Directory</span>':''}</div>`;
}
function facts(role) {
  return `<div class="facts"><span>${icon('globe',15)}Remote</span><span>${icon('clock',15)}${esc(role.time)}</span></div>`;
}
function card(role) {
  const tracked=findApp(projectKey(role.id));
  const id=esc(role.id);
  const title=esc(role.title);
  if(!role.skills) {
    return `<article class="card" data-id="${id}"><div class="card-head"><div><h3>${title}</h3><p>${esc(role.organisation)}</p></div></div>
    ${bookmarkButton(role)}<p class="summary">This opportunity is no longer in the directory. Check its original source for updates.</p>
    ${link(role.url,'Visit original source')}</article>`;
  }
  return `<article class="card" data-id="${id}">
    <div class="card-head">${brand(role)}
      <div><h3><button data-action="details">${title}</button></h3><p>${esc(role.organisation)}</p></div>
    </div>${bookmarkButton(role)}
    <p class="summary">${esc(role.summary)}</p>
    ${tags(role)}
    <div class="card-foot">${facts(role)}
      <button class="text-button" data-action="details" aria-label="View details for ${title}">${tracked?icon('check',16):''}View details</button>
    </div>
  </article>`;
}

function renderSaved() {
  $('savedCount').textContent=bookmarks.length;
  $('shortlist').innerHTML=bookmarks.length ? bookmarks.map(b=>card(findProject(b.id)||b)).join('') :
    none('bookmark','Start a shortlist','Use the bookmark on any project to save it for later.','explore','Explore opportunities');
}
const normalise = input => input.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\u0600-\u06FF]+/g,' ').trim();
function matches(item,query) {
  if (!query.trim()) return true;
  const searchable=normalise([item.title,item.organisation,item.summary,item.keywords,item.skills?.join(' '),item.area,item.kind,item.notes,item.time,'remote'].join(' '));
  return normalise(query).split(' ').every(term=>term.length<=2?searchable.split(' ').includes(term):searchable.includes(term));
}
const logoDomains = new Map(Object.entries({
  "DataKind": "datakind.org",
  "TED Translators": "ted.com",
  "Humanitarian OpenStreetMap Team": "hotosm.org",
  "scikit-learn": "scikit-learn.org",
  "Cochrane Crowd": "cochrane.org",
  "Schoolhouse.world": "schoolhouse.world",
  "WordPress": "wordpress.org",
  "United Nations Volunteers": "unv.org",
  "Mozilla Common Voice": "mozilla.org",
  "OpenMRS": "openmrs.org",
  "Galaxy Zoo · Zooniverse": "zooniverse.org",
  "Catchafire": "catchafire.org",
  "Smithsonian Institution": "si.edu",
  "pandas": "pandas.pydata.org",
  "iNaturalist": "inaturalist.org",
  "OWASP Foundation": "owasp.org",
  "LibriVox": "librivox.org",
  "KiCad": "kicad.org",
  "Distributed Proofreaders": "pgdp.net",
  "WordPress Polyglots": "wordpress.org",
  "GitHub": "github.com"
}));
function brand(role) {
  const domain=logoDomains.get(role.organisation);
  if(!domain) return `<span class="brand-art">${esc(role.organisation.slice(0,2).toUpperCase())}</span>`;
  return `<span class="brand-art"><img src="https://www.google.com/s2/favicons?domain=${domain}&amp;sz=128" data-host="${domain}" alt="" referrerpolicy="no-referrer" width="56" height="56"></span>`;
}
document.addEventListener('error', event=>{
  const image=event.target;
  if(!image.matches?.('.brand-art img')) return;
  if(image.dataset.host){
    image.src='https://icons.duckduckgo.com/ip3/'+image.dataset.host+'.ico';
    delete image.dataset.host;
  } else {
    const fallback=document.createElement("span");
    fallback.textContent="Logo unavailable";
    image.replaceWith(fallback);
  }
},true);
function assignmentCard(role) {
  return `<article class="card assignment" data-id="${esc(role.id)}">
    <div class="assignment-banner">${brand(role)}${bookmarkButton(role)}</div>
    <div class="assignment-body"><p class="assignment-org">${esc(role.organisation)}</p>
    <h3><button data-action="details">${esc(role.title)}</button></h3>
    <span class="duration">${icon('clock',14)} ${esc(role.time)}</span></div></article>`;
}
function renderCards() {
  const query=$('query').value;
  const rows=catalogue.filter(item=>
    (field==='All'||item.area===field) &&
    Object.entries(filters).every(([key,value])=>!value||item[key]===value) && matches(item,query)
  );
  const sort=$('sort').value;
  if(sort!=='rank') rows.sort((a,b)=>a[sort].localeCompare(b[sort],'en'));
  const numActive=Object.values(filters).filter(Boolean).length;
  $('filterCount').hidden=!numActive;
  $('filterCount').textContent=numActive;
  $('filters').classList.toggle('active',Boolean(numActive));
  $('reset').hidden=!query&&!numActive&&field==='All';
  $('resultCount').textContent=rows.length===1?'1 opportunity':rows.length+' opportunities';
  $('cards').innerHTML=rows.length?rows.slice(0,limit).map(assignmentCard).join(''):
    (catalogue.length ? none('search','No matching opportunities','Try a broader search or remove a filter.','reset','Clear search'):
      none('globe','Directory unavailable','Check your connection and try again.','reload','Reload directory'));
  $('more').hidden=rows.length<=limit;
  for (const el of $('areas').children) el.setAttribute('aria-pressed',String(el.dataset.area===field));
}
function resetFilters() {
  $('query').value='';
  filters={...emptyFilters};
  field='All';
  limit=10;
  $('areas').scrollLeft=0;
  renderCards();
}
function filterDialog() {
  const select=(name,label,first,options)=>`<label class="field">${label}<select name="${name}">${option('',first,filters[name])}${choices(options,filters[name])}</select></label>`;
  openDialog('Filter opportunities',`<form id="filterForm">
    ${select('level','Experience','Any experience',['Beginner','Some experience','Varies'])}
    <p class="filter-note">Experience levels are our suggestions. Each host sets its own requirements.</p>
    ${select('time','Time commitment','Any schedule',[...new Set(catalogue.map(p=>p.time))])}
    ${select('kind','Opportunity type','All types',['Project','Programme','Directory'])}
    <p class="filter-note">A directory lists multiple roles. A project or programme gives you a specific way to contribute.</p>
    <div class="dialog-footer"><button type="button" id="clearMore" class="text-button push">Reset filters</button>
    <button class="primary" type="submit">Apply filters</button></div></form>`);
  $('clearMore').onclick=()=>{for(const el of $('filterForm').querySelectorAll('select')) el.value='';};
  $('filterForm').onsubmit=event=>{
    event.preventDefault();
    filters=Object.fromEntries(new FormData(event.currentTarget));
    limit=10;
    renderCards();
    modal.close();
  };
}

function details(role) {
  if(!role) return;
  const app=findApp(projectKey(role.id));
  openDialog(role.title,`<div class="row-title">${brand(role)}<span>${esc(role.organisation)}</span>${bookmarkButton(role)}</div>
    <p>${esc(role.summary)}</p>${tags(role)}
    <div class="card-info"><span>${icon('tag',16)}${esc(role.kind)}</span>${facts(role)}
    <span>${icon('chart',16)}${esc(role.level)}</span></div>
    <h3>How to get started</h3><p>${esc(role.firstStep)}</p>
    <p class="note inset">Unpaid volunteering. Check eligibility and availability with the host. Tracking here does not submit an application.</p>
    <div class="dialog-footer"><button class="outline" id="track">${icon('folder')}${app?'Edit application':'Track application'}</button>
      ${link(role.url,role.kind==='Directory'?'Browse listings':'Visit project','primary')}</div>`);
  $('track').onclick=()=>editor(app,role);
}

function repaint() {
  renderCards();
  renderSaved();
  renderTracker();
}
let refreshID=0;
async function refresh() {
  const id=++refreshID;
  const state=await storage.lists();
  if (id!==refreshID) return;
  ({applications,bookmarks}=state);
  repaint();
  if (modal.open) {
    const btn=modal.querySelector('.bookmark');
    if (btn) btn.outerHTML=bookmarkButton(findProject(btn.dataset.id));
  }
}
async function commit(work,message,close=true) {
  try {
    const result=await work;
    await refresh();
    channel?.postMessage('update');
    if(close) modal.close();
    if(!modal.open) showToast(typeof message==='function'?message(result):message);
    return true;
  } catch {
    failure();
    return false;
  }
}
async function toggleSave(button,id) {
  const candidate=findProject(id)||bookmarks.find(row=>row.id===id);
  if(!candidate)return;
  const adding=!isSaved(id);
  const area=modal.open?modal:$(currentPage());
  const index=[...area.querySelectorAll('.bookmark')].indexOf(button);
  button.disabled=true;
  await commit(storage.changeBookmark(candidate,adding),adding?'Saved to your shortlist':'Bookmark removed',false);
  const buttons=area.querySelectorAll('.bookmark');
  buttons[Math.min(index,buttons.length-1)]?.focus({preventScroll:true});
  button.disabled=false;
}
function record(row) {
  const project=projectForApp(row);
  const heading=esc(row.title);
  return `<article class="record" data-id="${esc(row.id)}">
    <div class="record-main">
      <div class="row-title">${symbol(project)}<div><h3>${heading}</h3>${row.organisation?`<p>${esc(row.organisation)}</p>`:''}</div></div>
      ${row.notes?`<p class="record-notes">${esc(row.notes)}</p>`:''}
      ${row.due||row.url ? `<div class="short-line">
      ${row.due?`<span>Due ${new Date(row.due+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>`:''}
      ${row.url?link(row.url,'Visit website'):''}</div>`:''}
    </div>
    <div class="row-actions">
      <select data-status="${esc(row.id)}" aria-label="Status for ${heading}">${choices(storage.statuses,row.status)}</select>
      ${actionButton('edit','pencil','Edit '+row.title)}
      ${actionButton('remove','trash','Delete '+row.title,'danger')}
    </div></article>`;
}
function renderTracker() {
  const status=$('appStatus').value;
  const q=$('appQuery').value;
  const shown=applications.filter(row=>(!status||status===row.status)&&matches(row,q));
  $('records').innerHTML=shown.length ? shown.map(record).join(''):
    applications.length?none('search','No matches','Clear your search and status filter to see all applications.','show-all','Show all applications'):
    none('folder','Your tracker is empty','Open a project and choose “Track application”, or add a role from elsewhere.','explore','Explore opportunities');
}
function clearTrackerFilter() {
  $('appQuery').value='';
  $('appStatus').value='';
  renderTracker();
}
function editor(app,project) {
  const item=app||project;
  const rowId=app?.id || (project ? projectKey(project.id) : 'custom-'+crypto.randomUUID());
  openDialog(app?'Edit application':'Track an application',`
    <form id="entryForm">
      <label class="field">Role or project<input name="title" required maxlength="160" value="${esc(item?.title)}" autocomplete="off" placeholder="e.g. Data Science Volunteer"></label>
      <label class="field">Organisation<input name="organisation" maxlength="140" value="${esc(item?.organisation)}" autocomplete="organization"></label>
      <div class="field-row">
        <label class="field">Status<select name="status">${choices(storage.statuses,app?.status||'Saved')}</select></label>
        <label class="field">Deadline (optional)<input name="due" type="date" value="${esc(app?.due)}" max="9999-12-31"></label>
      </div>
      <label class="field">Website (optional)<input name="url" type="url" placeholder="https://" maxlength="2048" value="${esc(item?.url)}"></label>
      <label class="field">Notes (optional)<textarea name="notes" rows="3" maxlength="1500" placeholder="Next step, documents or follow-up">${esc(app?.notes)}</textarea></label>
      <p class="note">Saved in this browser only. This does not contact the organisation.</p>
      <div class="dialog-footer"><button type="button" class="outline" data-action="close">Cancel</button>
      <button class="primary" type="submit">${app?'Save changes':'Save application'}</button></div>
    </form>`);
  const form=$('entryForm');
  if(!item) form.elements.title.focus();
  form.onsubmit=async event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    if (!values.title.trim()) return statusMessage('Please enter a role or project name.');
    try {storage.safeLink(values.url.trim());}
    catch {return statusMessage('Use a full https:// website address, or leave it blank.');}
    if(!app && findApp(rowId)) return statusMessage('This role is already in your tracker. Close and reopen it to edit.');
    const save=form.querySelector('[type=submit]');
    save.disabled=true;
    try {
      const row=storage.application({...values,id:rowId,updated:Date.now()});
      if(await commit(storage.saveApplication(row),app?'Changes saved':'Added to My applications')) clearTrackerFilter();
    } catch {statusMessage('Check the date and details, then try again.');}
    finally { save.disabled=false; }
  };
}
$('records').addEventListener('change',async event=>{
  const el=event.target;
  const item=findApp(el.dataset.status);
  if(!item) return;
  el.disabled=true;
  const done=await commit(storage.saveApplication({...item,status:el.value,updated:Date.now()}),'Status updated',false);
  if(!done){el.disabled=false;el.value=item.status;}
});

function backupDialog() {
  openDialog('Backup & restore',`
    <p>${applications.length} application${applications.length===1?'':'s'} and ${bookmarks.length} bookmark${bookmarks.length===1?'':'s'} in this browser.</p>
    <h3>Move to another device</h3><p>Download a backup here. On the other device, open this page and choose Restore file.</p>
    <p class="note inset">The JSON file contains your notes and links in plain text. Keep it private. Clearing site data removes the copy in your browser.</p>
    <div class="dialog-footer">
      <button class="outline" id="restore">${icon('upload')}Restore file</button>
      <button class="primary" id="export">${icon('download')}Download backup</button>
    </div>
    <div class="dialog-footer"><button class="text-button danger push" id="clearData">${icon('trash')}Delete data on this device</button></div>`);
  $('export').onclick=async()=>{
    try {
      const blob=await storage.backupFile();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.download='Free-Pak-Volunteer-'+new Date().toISOString().slice(0,10)+'.json';
      a.href=url;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch {statusMessage('The backup could not be prepared. Please try again.');}
  };
  $('restore').onclick=()=>{$('backupFile').value='';$('backupFile').click();};
  $('clearData').onclick=()=>confirmAction('Delete your data?',
    'All applications, notes and bookmarks for Free Pak Volunteer will be removed from this browser. You can only recover them from a backup.',
    'Delete my data',()=>commit(storage.clearLists(),'Applications and bookmarks removed'));
}
$('backupFile').onchange=async event=>{
  const file=event.target.files[0];
  if (!file)return;
  try {
    if (file.size>32*1024*1024) return statusMessage('Choose a backup smaller than 32 MB.');
    const backup=storage.parseBackup(await file.text());
    if(!modal.open)return;
    const total=backup.applications.length+backup.bookmarks.length;
    const conflicts=backup.applications.filter(x=>findApp(x.id)).length+backup.bookmarks.filter(x=>isSaved(x.id)).length;
    openDialog('Review backup',`<p>${esc(file.name)}</p>
    <h3>${backup.applications.length} application${backup.applications.length===1?'':'s'} · ${backup.bookmarks.length} bookmark${backup.bookmarks.length===1?'':'s'}</h3>
    <p>${total-conflicts} new record${total-conflicts===1?'':'s'}. ${conflicts} already here. Other entries will stay unchanged.</p>
    ${conflicts?`<label class="field">Matching entries<select id="conflicts">
    <option value="keep">Keep my current entries</option><option value="replace">Replace matches from backup</option></select></label>`:''}
    <div class="dialog-footer"><button class="outline" data-action="close">Cancel</button>
    <button class="primary" id="doRestore">Restore backup</button></div>`);
    $('doRestore').onclick=async event=>{
      const btn=event.currentTarget;
      const replace=$('conflicts')?.value==='replace';
      btn.disabled=true;
      const ok=await commit(storage.restore(backup,replace),count=>count?'Restored '+count+' '+(count===1?'record':'records'):'No new entries to restore');
      if(ok) clearTrackerFilter();
      else btn.disabled=false;
    };
  } catch {
    statusMessage('Invalid backup. Choose a Free Pak Volunteer JSON file. No entries were changed.');
  }
};

function stopTimer() {
  clearInterval(countdown);
  countdown=null;
  $('clock').textContent='1:00';
  $('timer').textContent='Start practice';
}
$('timer').onclick=()=>{
  if(countdown)return stopTimer();
  const end=Date.now()+60000;
  $('timer').textContent='Stop practice';
  countdown=setInterval(()=>{
    const remaining=Math.ceil((end-Date.now())/1000);
    if(remaining<1){stopTimer();showToast('Time is up. Try again with one specific result.');}
    else if(remaining<60) $('clock').textContent='0:'+String(remaining).padStart(2,'0');
  },250);
};
function compose() {
  openDialog('Draft a volunteer email',`
    <form id="emailForm">
    <label class="field">Team or organisation<input name="team" maxlength="100" placeholder="Organisation name"></label>
    <label class="field">Your skills<input name="skills" maxlength="150" placeholder="e.g. Python and data analysis"></label>
    <label class="field">One example of your work<input name="example" maxlength="240" placeholder="I cleaned survey data for a student project."></label>
    <label class="field">Email draft<textarea id="draft" rows="9"></textarea></label>
    <p class="note">Edit the draft before copying. Nothing is sent or stored.</p>
    <div class="dialog-footer"><button type="button" class="outline" data-action="close">Close</button>
    <button type="button" id="copy" class="primary">${icon('copy')}Copy email</button></div>
    </form>`);
  const form=$('emailForm'), draft=$('draft');
  const update=()=>{
    const {team,skills,example}=Object.fromEntries(new FormData(form));
    draft.value=`Dear ${team.trim()||'[organisation]'} team,\n\nI’m a student interested in volunteering remotely with your team. I can help with ${skills.trim()||'[your skills]'}. ${example.trim()||'[Describe one relevant project and your contribution.]'}\n\nDo you have a project where these skills would be useful? I’d be happy to share my CV and a sample of my work.\n\nBest regards,\n[Your name]`;
  };
  update();
  form.onsubmit=e=>e.preventDefault();
  form.querySelectorAll('input').forEach(input=>input.addEventListener('input',update));
  $('copy').onclick=async event=>{
    const button=event.currentTarget;
    try{ await navigator.clipboard.writeText(draft.value); button.textContent='Copied';}
    catch { draft.focus();draft.select();button.textContent='Select and copy'; }
  };
}

function about() {
  openDialog('How it works',`
    <h3>Find a volunteer project</h3><p>Search by role or skill and check a project’s first step. A directory takes you to a list of assignments. Each organisation decides who can join.</p>
    <h3>Apply with the host</h3><p>Use the official link to see current tasks, eligibility and deadlines. This independent directory is free. Availability, certificates and jobs are never guaranteed.</p>
    <h3>Track your progress</h3><p>Bookmark a project or track it in My applications. Your notes stay on this device. Use a backup to move them between browsers.</p>
    <div class="dialog-footer"><button class="primary" data-action="close">Got it</button></div>`);
}

function bind() {
  document.querySelectorAll('[data-icon]').forEach(el=>{
    el.outerHTML=icon(el.dataset.icon,el.dataset.icon==='search'?21:18);
  });
  $('areas').innerHTML=Object.entries(fields).map(([area,[glyph]])=>
    `<button class="chip" data-area="${esc(area)}">${icon(glyph,17)}${esc(area)}</button>`
  ).join('');
  $('areas').onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    field=button.dataset.area;
    limit=10;
    renderCards();
    button.scrollIntoView({inline:'nearest',block:'nearest'});
  };
  $('query').oninput=()=>{limit=10;renderCards();};
  const short=matchMedia('(max-width:940px)');
  const searchHint=()=>{$('query').placeholder=short.matches?'Role or skill':'Search by role, skill or organisation';};
  short.addEventListener('change',searchHint);
  searchHint();
  $('searchForm').onsubmit=event=>{
    event.preventDefault();
    $('query').blur();
    renderCards();
    $('results').scrollIntoView({block:'start'});
  };
  $('sort').onchange=renderCards;
  for (const [id,list] of [['gridView',false],['listView',true]]) {
    $(id).onclick=()=>{
      $('cards').classList.toggle('list-view',list);
      $('gridView').setAttribute('aria-pressed',String(!list));
      $('listView').setAttribute('aria-pressed',String(list));
    };
  }
  $('filters').onclick=filterDialog;
  $('reset').onclick=resetFilters;
  $('more').onclick=()=>{
    const first=limit;
    limit+=10;renderCards();
    $('cards').children[first]?.querySelector('h3 button')?.focus({preventScroll:true});
  };
  $('add').onclick=()=>editor();
  $('appStatus').innerHTML=option('','All statuses','')+choices(storage.statuses);
  $('appStatus').onchange=renderTracker;
  $('appQuery').oninput=renderTracker;
  $('compose').onclick=compose;
  // Give the whole card a pointer target while preserving text selection and keyboard buttons.
  for (const container of [$('cards'),$('shortlist')]) {
    container.addEventListener('click',event=>{
      const target=event.target.closest('article[data-id]');
      if (target && !event.target.closest('button, a') && !window.getSelection()?.toString()) {
        details(findProject(target.dataset.id));
      }
    });
  }
  document.addEventListener('click',event=>{
    const btn=event.target.closest('[data-action]');
    if(!btn) return;
    const id=btn.closest('[data-id]')?.dataset.id;
    switch(btn.dataset.action) {
      case 'details':details(findProject(id));break;
      case 'bookmark':toggleSave(btn,id);break;
      case 'close':modal.close();break;
      case 'explore':resetFilters();location.hash='explore';break;
      case 'edit':editor(findApp(id));break;
      case 'remove':confirmAction('Delete this application?','This will remove “'+findApp(id).title+'” and its notes from your tracker.','Delete application',()=>commit(storage.deleteApplication(id),'Application removed'));break;
      case 'show-all':clearTrackerFilter();break;
      case 'reset':resetFilters();break;
      case 'backup':backupDialog();break;
      case 'about':about();break;
      case 'reload':location.reload();break;
    }
  });
  window.addEventListener('hashchange',navigate);
  if(channel) channel.onmessage=()=>refresh().catch(failure);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)refresh().catch(failure);
  });
  window.addEventListener('pageshow',event=>{if(event.persisted) refresh().catch(failure);});
}
async function init() {
  let state;
  try {
    state=await storage.start();
  } catch {
    $('storageWarning').textContent='Could not open your saved data. Close other tabs and reload to try again.';
    $('storageWarning').hidden=false;
    $('resultCount').textContent='Loading failed.';
    return;
  }
  ({catalogue,applications,bookmarks}=state);
  if(storage.warnings.length){
    $('storageWarning').hidden=false;
    $('storageWarning').textContent=storage.warnings.join(' ');
  }
  bind();
  repaint();
  navigate();
}
init();
