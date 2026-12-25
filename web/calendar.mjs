import {address, byForm, examples, guesses, pages, pair, parse, value} from './calendar-model.mjs';

// The calendar and the full explorer use the same checked rows and issue names.
const groups = byForm(LTB.hearing);
const rounds = examples.map(args => pair(groups, ...args)).filter(Boolean);
for (const [form, rows] of groups) {
  if (!rounds.some(r => r.form === form)) {
    rounds.push(pair(groups, form, rows[0].quarter_start, rows.at(-1).quarter_start));
  }
}
let current;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const dates = rows => rows.map(({quarter_start:q}) => [q,quarter(q)]);
const label = form => form + ' · ' + (forms[form] || form);

function strip(id, parts) {
  const elements = parts.map((amount,i) => {
    const page = el('span','');
    page.style.setProperty('--page-part',amount*100+'%');
    page.style.setProperty('--lag',Math.min(65,1400/parts.length)*i+'ms');
    return page;
  });
  $(id).replaceChildren(...elements);
}

function paint() {
  const {a,b,answer} = current;
  const left = pages(a.mean_days);
  const right = answer ? pages(b.mean_days) : [];
  const columns = Math.min(15, Math.max(8,left.length,right.length));
  $('waitScene').style.setProperty('--columns',columns);
  strip('beforeWait',left);
  strip('afterWait',right);
  $('afterWait').classList.toggle('unturned',!answer);
}

function answerText() {
  const {delta, from, to, a, b} = current;
  const amount = Math.abs(delta);
  const verb = delta < 0 ? 'shorter' : 'longer';
  const feedback = amount ? value(amount) + (amount === 1 ? ' day ' : ' days ') + verb : 'The same average wait';
  put('waitTitle',feedback);
  put('waitStory',value(a.mean_days)+' days in '+quarter(from)+' → '+value(b.mean_days)+' days in '+quarter(to)+'.');
  if (amount >= 14) put('waitStory',$('waitStory').textContent+' That’s about '+Math.round(amount/7)+' weeks '+verb+'.');
}

function question() {
  const {a, b, from, to} = current;
  put('waitTitle','What was the wait in '+quarter(to)+'?');
  put('waitPrompt','In '+quarter(from)+', the average was '+value(a.mean_days)+' days. Guess the new average.');
  const choices = guesses(LTB.hearing,current);
  $('dayGuesses').replaceChildren(...choices.map(guess=>{
    const button = el('button',value(guess)+' ');
    button.append(el('span','days'));
    button.onclick = () => {
      const message = guess === b.mean_days ? 'You picked the published average.' :
        'Your guess was '+value(guess)+' days. The average was '+value(b.mean_days)+' days.';
      show({...current,answer:true,fallback:false},message);
    };
    return button;
  }));
}

function source(id, row) {
  const q = row.quarter_start;
  $(id).href = LTB.reports[q+'-'+row.standard_business_days];
  put(id,row.form+' · '+quarter(q)+' (Excel)');
}

function endOptions(end) {
  const allowed = groups.get($('waitForm').value).filter(r => r.quarter_start > $('waitFrom').value);
  options('waitTo',dates(allowed));
  $('waitTo').value = allowed.find(r => r.quarter_start === end)?.quarter_start ?? allowed.at(-1).quarter_start;
}

function startOptions(start,end) {
  const rows = groups.get($('waitForm').value).slice(0,-1);
  options('waitFrom',dates(rows));
  $('waitFrom').value = rows.find(r => r.quarter_start === start)?.quarter_start ?? rows[0].quarter_start;
  endOptions(end);
}

function edit(open) {
  $('waitSettings').hidden = !open;
  $('waitCustomize').setAttribute('aria-expanded',String(open));
  put('waitCustomize',open ? 'Close options' : 'Change issue or dates');
  if (open) {
    $('waitForm').value = current.form;
    startOptions(current.from,current.to);
    $('waitForm').focus();
  }
}

function show(next,feedback='',navigated=false) {
  current = next;
  const {answer, form, from, to, a, b} = next;
  if (!navigated) history.replaceState(null,'',address(current));
  $('calendar').classList.toggle('guessing',!answer);
  edit(false);
  put('copyNotice','');
  put('waitNotice',next.fallback ? 'Those quarters are unavailable. Showing the starting example.' : feedback);
  put('waitName',label(form));
  put('startLabel',quarter(from));
  put('endLabel',quarter(to));
  put('startValue',value(a.mean_days)+' days');
  put('endValue',answer ? value(b.mean_days)+' days' : '? days');
  source('waitSourceA',a);
  source('waitSourceB',b);
  paint();
  $('waitPlay').hidden = answer;
  $('waitAnswer').hidden = !answer;
  $('waitReplay').hidden = still.matches;
  if (answer) answerText(); else question();
  if (!navigated) {
    $('waitTitle').focus({preventScroll:true});
    $('calendar').scrollIntoView({block:'start'});
  }
}

function custom(answer) {
  const chosen = pair(groups,$('waitForm').value,$('waitFrom').value,$('waitTo').value);
  show({...chosen,answer});
}
function nextIssue() {
  const i = rounds.findIndex(r => r.form === current.form);
  show({...rounds[(i+1)%rounds.length],answer:false});
}

if (groups.size) {
  options('waitForm',[...groups.keys()].map(key=>[key,label(key)]));
  $('waitForm').onchange = () => startOptions($('waitFrom').value,$('waitTo').value);
  $('waitFrom').onchange = () => endOptions($('waitTo').value);
  $('waitCustomize').onclick = () => edit($('waitSettings').hidden);
  $('showWait').onclick = () => custom(true);
  $('playWait').onclick = () => custom(false);
  $('nextWait').onclick = nextIssue;
  $('waitReplay').onclick = paint;
  $('waitSkip').onclick = () => show({...current,answer:true,fallback:false});
  $('openWaitPlot').onclick = () => {
    $('pick').value = current.form;
    $('when').value = current.to;
    $('unit').value = 'mean_days';
    different('pick');
    render();
    $('pick').focus({preventScroll:true});
    $('title').scrollIntoView({block:'start'});
  };
  $('copyWait').onclick = async () => {
    const url = new URL(address(current),location.href);
    try {
      await navigator.clipboard.writeText(url.href);
      put('copyNotice','Link copied.');
    } catch {
      put('copyNotice','Copy this link manually. '+url.href);
    }
  };
  still.addEventListener('change',()=>{$('waitReplay').hidden=still.matches});
  const read = () => show(parse(groups,location.hash),'',true);
  read();
  $('calendar').hidden = false;
  window.addEventListener('hashchange',read);
  if (current.answer) {
    // Bring the answer and both measurements into view on shared links.
    window.addEventListener('load',() => {
      if (!window.scrollY) $('calendar').scrollIntoView({block:'start'});
    }, {once:true});
  }
}
