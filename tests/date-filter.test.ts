import { expect, it } from 'vitest';
import { relativeDateHint, datePredicate, type DateOperator, type Preset, type Target } from '../src/date-filter';
import { PropertyIndex } from '../src/index';
import { hasRelativeDates, matchingNotes, type ValueFilter } from '../src/value-filter';

const now = new Date(2024,2,1,12);
const specific = (value:string):Target => ({preset:'Specific date',value});
const preset = (preset:Preset,value=''):Target => ({preset,value});

it.each([
  ['Today','2024-03-01','2024-03-01'],['Yesterday','2024-02-29','2024-02-29'],
  ['Tomorrow','2024-03-02','2024-03-02'],['This week','2024-02-26','2024-03-03'],
  ['Last week','2024-02-19','2024-02-25'],['Next week','2024-03-04','2024-03-10'],
  ['Last month','2024-02-01','2024-02-29'],['This month','2024-03-01','2024-03-31'],
  ['Next month','2024-04-01','2024-04-30'],['Past N days','2024-02-28','2024-03-01'],
  ['Next N days','2024-03-01','2024-03-03']
] as const)('resolves %s across leap day and month boundaries',(name,first,last)=>{
  const rule = {withTime:true,start:preset(name,'3')};
  const test = datePredicate('is on',rule,now)!;
  expect(test(first+'T00:00')).toBe(true);
  expect(test(last+'T23:59:59.999')).toBe(true);
  for(const [day,delta] of [[first,-1],[last,1]] as const){
    const d = new Date(day+'T12:00Z');
    d.setUTCDate(d.getUTCDate()+delta);
    expect(test(d.toISOString().slice(0,16))).toBe(false);
  }
});

it.each([
  ['is on',[false,true,false]],['is before',[true,false,false]],['is after',[false,false,true]],
  ['is on or before',[true,true,false]],['is on or after',[false,true,true]]
] as const)('compares %s by local minute',(op,expected)=>{
  const test = datePredicate(op,{withTime:true,start:specific('2024-03-01T09:00')},now)!;
  expect(['08:59','09:00:44','09:01'].map(t=>test('2024-03-01T'+t))).toEqual(expected);
  expect(test('2024-02-30T09:00')).toBe(false);
  expect(test('2024-03-01')).toBe(false);
});

it('rejects invalid, empty and reversed bounds and supports inclusive mixed ranges',()=>{
  const range = (start:Target,end?:Target)=>datePredicate('is between',{withTime:false,start,end},now);
  expect(range(specific('2024-02-30'),preset('Today'))).toBeUndefined();
  expect(range(preset('Today'))).toBeUndefined();
  expect(range(preset('Tomorrow'),preset('Yesterday'))).toBeUndefined();
  for(const value of ['0','-1','2.5','']) expect(range(preset('Past N days',value),preset('Today'))).toBeUndefined();
  const test = range(specific('2024-02-29'),preset('Today'))!;
  expect(['2024-02-28','2024-02-29','2024-03-01','2024-03-02','bad'].map(test)).toEqual([false,true,true,false,false]);
});

it('resolves local year rollover per evaluation and ignores empty or missing keys',()=>{
  const source = new PropertyIndex();
  source.update('old',{due:'2024-12-31'});
  source.update('new',{due:'2025-01-01'});
  source.update('empty',{due:null});
  source.update('missing');
  const filter = (operator:DateOperator,start:Target):ValueFilter=>({mode:'all',conditions:[{
    property:'due',propertyLabel:'due',operator,value:JSON.stringify({withTime:false,start}),label:start.preset
  }]});
  const current = filter('is on',preset('This month'));
  expect(hasRelativeDates(current)).toBe(true);
  expect(hasRelativeDates(filter('is on',specific('2025-01-01')))).toBe(false);
  expect(matchingNotes(source,current,new Date(2024,11,31,23,59))).toEqual(new Set(['old']));
  expect(matchingNotes(source,current,new Date(2025,0,1))).toEqual(new Set(['new']));
  expect(matchingNotes(source,filter('is before',preset('Today')),new Date(2025,0,1))).toEqual(new Set(['old']));
});

it('describes the exact local boundaries of rolling days and date-time comparisons', () => {
  const today = new Date(2026,11,30,23,59);
  const rule = {withTime:true,start:preset('Next N days','3')};
  const format = (date:Date) => date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  const first = format(today) + ' 00:00', last = format(new Date(2027,0,1)) + ' 23:59';
  expect(relativeDateHint('is on',rule,today)).toBe(first + ' – ' + last + ' · Includes today');
  expect(relativeDateHint('is before',rule,today)).toBe('Before ' + first);
  expect(relativeDateHint('is after',rule,today)).toBe('After ' + last);
  expect(relativeDateHint('is on or before',rule,today)).toBe('Through ' + last);
  expect(relativeDateHint('is on or after',rule,today)).toBe('From ' + first);
  expect(relativeDateHint('is on',{withTime:false,start:specific('2026-12-31')},today)).toBe('');
  expect(relativeDateHint('is between',{withTime:false,start:preset('Tomorrow'),end:preset('Yesterday')},today)).toBe('No dates in this range');
});
