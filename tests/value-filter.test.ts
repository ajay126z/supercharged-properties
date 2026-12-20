import { expect, it } from 'vitest';
import { PropertyIndex } from '../src/index';
import { changeCondition, matchingNotes, type Condition, type ValueFilter } from '../src/value-filter';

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
