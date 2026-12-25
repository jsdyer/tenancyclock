import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {address, byForm, examples, guesses, pageDays, pages, pair, parse, value} from '../web/calendar-model.mjs';

const load = f => readFileSync(new URL('../web/'+f,import.meta.url),'utf8');
const data = JSON.parse(load('data.js').split(/^const LTB=/)[1].trim().slice(0,-1));
const rows = data.hearing;
const groups = byForm(rows);
const csv = new Map(load('hearings.csv').trim().split('\n').slice(1).map(line => {
  const [q,form,mean] = line.split(',');
  return [q+form,Number(mean)];
}));

test('T6 uses two published averages, with days independent of the service standard',()=>{
  const round = parse(groups,'');
  assert.equal(address(round),'#form=T6&from=2023-07&to=2026-04&view=play');
  assert.equal(round.a.mean_days,449.66);
  assert.equal(round.b.mean_days,171.7);
  assert.equal(round.delta,-277.96);
  assert.equal(value(round.delta),'-277.96');
  assert.deepEqual(guesses(rows,round),[49.5,171.7,306.19]);
  assert.equal(Math.round(round.delta/7),-40);
  assert.equal(pages(round.a.mean_days).length,15);
  assert.equal(pages(round.b.mean_days).length,6);
  assert.ok(examples.every(e=>pair(groups,...e)));
});

test('Every pair, answer and reference agrees with the CSV including missing data and partial pages',()=>{
  let count = 0;
  assert.equal(pageDays,30);
  assert.deepEqual(pages(0),[]);
  assert.deepEqual(pages(60),[1,1]);
  assert.deepEqual(pages(75),[1,1,.5]);
  for (const [form,list] of groups) {
    for (const [i,first] of list.entries()) {
      const from = first.quarter_start;
      const a = csv.get(from+form);
      assert.equal(first.mean_days,a);
      assert.ok(data.reports[from+'-'+first.standard_business_days].startsWith('https://tribunalsontario.ca/documents/'));
      assert.ok(Math.abs(pages(a).reduce((sum,k)=>sum+k*pageDays,0)-a) < 1e-7);
      for (const second of list.slice(i+1)) {
        const to = second.quarter_start;
        const b = csv.get(to+form);
        const selection = {form,from,to,answer:true};
        const round = parse(groups,address(selection));
        assert.equal(round.delta,(Math.round(100*b)-Math.round(100*a))/100);
        assert.equal(round.answer,true);
        const options = guesses(rows,round);
        assert.ok(options.includes(b));
        assert.equal(new Set(options).size,3);
        assert.equal(address(round),address(selection));
        count++;
      }
    }
  }
  assert.ok(count>=848);
});

test('Missing or reversed quarters cannot become a zero or a fake answer',()=>{
  for (const bad of ['form=L5&from=2024-01&to=2026-04','form=T6&from=2026-04&to=2023-07',
    'form=T6&from=2025-07&to=2025-07','form=missing','form=T6&from=2023-07']) {
    const state = parse(groups,'#'+bad+'&view=answer');
    assert.ok(state.fallback);
    assert.equal(state.answer,false);
  }
});

test('A new release and a form beyond the examples work in any source order',()=>{
  const extra = byForm([{form:'T99',quarter_start:'2028-04',mean_days:0},
    {form:'L99',quarter_start:'2028-01',mean_days:50},
    {form:'T99',quarter_start:'2027-07',mean_days:0}]);
  assert.equal(extra.size,1);
  const round = parse(extra,'');
  assert.equal(round.form,'T99');
  assert.equal(round.delta,0);
  assert.equal(round.from,'2027-07');
  assert.equal(round.to,'2028-04');
});
