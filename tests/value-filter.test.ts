import { expect, it } from 'vitest';
import { PropertyIndex } from '../src/index';
import { changeCondition, matchingNotes, operatorsFor, type Condition, type ValueFilter } from '../src/value-filter';

const key = {property:'tags', propertyLabel:'tags'};
const has = (label:string, negative=false):Condition => ({...key, operator:negative?'is not':'is',label,value:JSON.stringify(['string',label])});
const index=new PropertyIndex();
index.update('both',{tags:['a','b','a']});
index.update('one',{tags:['a']});
index.update('empty',{tags:[]});
index.update('null',{tags:null});
index.update('mixed',{tags:[null,'b']});
index.update('other',{author:'AJ'});
index.update('bare');
const paths=(...conditions:Condition[])=>matchingNotes(index,{mode:'all',conditions});
it('distinguishes equality, absence, explicit emptiness and populated lists',()=>{
  expect(paths(has('a'))).toEqual(new Set(['both','one']));
  expect(paths(has('a',true))).toEqual(new Set(['empty','null','mixed']));
  expect(paths({...key,operator:'is empty'})).toEqual(new Set(['empty','null']));
  expect(paths({...key,operator:'is not empty'})).toEqual(new Set(['both','one','mixed']));
  expect(paths({...key,operator:'exists'})).toEqual(new Set(['both','one','mixed','empty','null']));
  expect(paths({...key,operator:'does not exist'})).toEqual(new Set(['bare','other']));
  expect(paths(has('a'),has('b'))).toEqual(new Set(['both']));
  expect(matchingNotes(index,{mode:'any',conditions:[has('a'),has('b')]})).toEqual(new Set(['both','one','mixed']));
});
it('chooses OR for alternatives and AND for exclusions, mixed conditions and different properties',()=>{
  const pair=(a:Condition,b:Condition)=>changeCondition(changeCondition(null,0,a),1,b)!;
  expect(pair(has('a'),has('b')).mode).toBe('any');
  expect(pair(has('a',true),has('b',true)).mode).toBe('all');
  expect(pair(has('a'),has('b',true)).mode).toBe('all');
  expect(pair(has('a'),{...has('b'),property:'author'}).mode).toBe('all');
  const custom:ValueFilter={...pair(has('a'),has('b')),mode:'all',manual:true};
  expect(changeCondition(custom,2,has('c'))?.mode).toBe('all');
});
it('tracks missing keys after moves and preserves typed identities',()=>{
  const source=new PropertyIndex();source.update('old');source.remove('old');source.update('new',{});
  source.update('text',{tags:'1'});source.update('number',{tags:1});
  expect(matchingNotes(source,{mode:'all',conditions:[has('1')]})).toEqual(new Set(['text']));
  expect(matchingNotes(source,{mode:'all',conditions:[{...key,operator:'does not exist'}]})).toEqual(new Set(['new']));
});

it('matches literal folded text per list item and negates at note level',()=>{
  const source = new PropertyIndex();
  source.update('both',{tags:['Café.*','other','CAFÉ.*']});
  source.update('one',{tags:'cafe'});
  source.update('empty',{tags:[]});
  source.update('number',{tags:1});
  source.update('missing');
  const term:Condition = {...key,operator:'contains',value:'fe\u0301.*',label:'fé.*'};
  const negative:Condition = {...term,operator:'does not contain'};
  expect(matchingNotes(source,{mode:'all',conditions:[term]})).toEqual(new Set(['both']));
  expect(matchingNotes(source,{mode:'all',conditions:[negative]})).toEqual(new Set(['one']));
  expect(changeCondition(changeCondition(null,0,term),1,has('a'))?.mode).toBe('any');
  expect(changeCondition(changeCondition(null,0,negative),1,has('a'))?.mode).toBe('all');
});

it('compares numeric values including zero and fractions without coercing strings, empty or boolean values',()=>{
  const source = new PropertyIndex();
  for (const [name,score] of Object.entries({low:-0.5,zero:0,two:2,ten:10,text:'10',blank:null,check:true,list:[3,4]}))
    source.update(name,{score});
  const rule = (operator:'>'|'≥'|'<'|'≤',value:string):Condition =>
    ({property:'score',propertyLabel:'score',operator,value,label:value});
  const find = (...conditions:Condition[]) => matchingNotes(source,{mode:'all',conditions});
  expect(find(rule('>','2'))).toEqual(new Set(['ten','list']));
  expect(find(rule('≤','0'))).toEqual(new Set(['low','zero']));
  expect(find(rule('<','0'))).toEqual(new Set(['low']));
  const range = changeCondition(changeCondition(null,0,rule('≥','-0.5')),1,rule('<','2'))!;
  expect(range.mode).toBe('all');
  expect(matchingNotes(source,range)).toEqual(new Set(['low','zero']));
});

it('infers available comparisons from indexed types and honors configured types',()=>{
  const source = new PropertyIndex();
  source.update('one',{rating:3,done:true,mixed:['4',5]});
  const rating = source.properties.get('rating');
  expect(operatorsFor(rating)).toContain('≥');
  expect(operatorsFor(rating)).not.toContain('contains');
  expect(operatorsFor(source.properties.get('done'))).toEqual(operatorsFor());
  expect(operatorsFor(source.properties.get('mixed'))).toEqual(expect.arrayContaining(['contains','≥']));
  expect(operatorsFor(rating,'text')).not.toContain('≥');
  expect(operatorsFor(undefined,'number')).toContain('≥');
  for (const type of ['date','datetime']) {
    const ops = operatorsFor(source.properties.get('mixed'),type);
    expect(ops).toContain('is between');
    expect(ops).not.toContain('contains');
    expect(ops).not.toContain('≥');
  }
});
