import { expect, it } from 'vitest';
import { loadProfiles, loadViewState, sameKeys } from '../src/profiles';
it('restores and normalizes saved profiles without accepting malformed data', () => {
  const profiles = loadProfiles([
    { id: 'a', name: ' Writing ', keys: ['Status', 'status', 4, ' deadline '] },
    { id: 'a', name: 'Duplicate ID', keys: [] },
    { id: 'b', name: 'writing', keys: [] },
    { id: 'c', name: 'Broken', keys: 'status' },
    null
  ]);
  expect(profiles).toEqual([{ id: 'a', name: 'Writing', keys: ['status', 'deadline'] }]);
  expect(loadProfiles(undefined)).toEqual([]);
  expect(loadProfiles({})).toEqual([]);
});
it('compares profile membership without depending on selection order', () => {
  expect(sameKeys(['a', 'b'], ['b', 'a'])).toBe(true);
  expect(sameKeys(['a'], ['a', 'b'])).toBe(false);
});

it('loads inline view state with safe defaults and normalized keys', () => {
  expect(loadViewState(undefined)).toEqual({profiles:[],scope:null,activeProfile:null});
  expect(loadViewState({profiles:[{id:'a',name:'Reading',keys:['Author']}],scope:['Author','author',2],activeProfile:'a'})).toEqual({profiles:[{id:'a',name:'Reading',keys:['author']}],scope:['author'],activeProfile:'a'});
  expect(loadViewState({profiles:[],scope:[],activeProfile:'missing'})).toEqual({profiles:[],scope:[],activeProfile:null});
});

it('normalizes optional folders for profiles and source selections without changing old shapes',()=>{
 const old={id:'old',name:'Old',keys:['status']};expect(loadProfiles([old])).toEqual([old]);
 expect(loadProfiles([{...old,folders:['/Books/','Books/Sub','Other','Books',4]}])[0].folders).toEqual(['Books','Other']);
 expect(loadProfiles([{...old,folders:'Books'}])[0].folders).toEqual([]);
 expect(loadViewState({folders:['Other','Books/Sub','Books']})).toMatchObject({folders:['Books','Other'],scope:null});
 expect(loadViewState({folders:null}).folders).toEqual([]);
});
it('loads optional manual orders without adding fields to legacy profiles and states',()=>{
 expect(loadProfiles([{id:'a',name:'A',keys:['status']}])[0]).not.toHaveProperty('order');
 expect(loadProfiles([{id:'a',name:'A',keys:['status'],order:[' STATUS ',false,'status','a']}])[0].order).toEqual(['status','a']);
 expect(loadViewState({manualOrder:[' STATUS ','status'],customOrder:['Author'],profiles:[]})).toMatchObject({manualOrder:['status'],customOrder:['author']});
 expect(loadViewState({manualOrder:'bad'})).not.toHaveProperty('manualOrder');expect(loadViewState(null)).not.toHaveProperty('customOrder');
});

it('round trips typed rules, relative dates and a manual match mode for YAML and Inline views',()=>{
  const rule=JSON.stringify({withTime:false,start:{preset:'Today',value:''}});
  const filter={mode:'any',manual:true,conditions:[
    {property:'due',propertyLabel:'Due',operator:'is before',value:rule,label:'Today'},
    {property:'rating',propertyLabel:'Rating',operator:'≥',value:'3.5',label:'3.50'},
    {property:'title',propertyLabel:'Title',operator:'contains',value:'draft',label:'Draft'},
    {property:'tags',propertyLabel:'tags',operator:'is',value:'["string","work"]',label:'work'},
    {property:'done',propertyLabel:'done',operator:'does not exist'}
  ]};
  const profile={id:'a',name:'Focus',keys:['title'],filter};
  const state={profiles:[profile],scope:['title'],activeProfile:'a'};
  expect(loadViewState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  expect(loadProfiles([profile])[0].filter).not.toBe(filter);
});

it('rejects corrupt groups as a whole without losing the profile or an older view',()=>{
  const valid={property:'tag',propertyLabel:'tag',operator:'exists'};
  for (const rule of [{...valid,operator:'broken'},{...valid,operator:'is before',value:'{',label:'bad'},
    {...valid,operator:'is on',value:'{"withTime":false,"start":{"preset":"never"}}',label:'never'},
    {...valid,operator:'is',value:'not json',label:'test'},{...valid,operator:'>',value:'NaN',label:'NaN'}]) {
    const profile={id:'a',name:'Focus',keys:['tag']};
    expect(loadProfiles([{...profile,filter:{mode:'all',conditions:[valid,rule]}}])).toEqual([profile]);
  }
});

it('round trips local property sort choices and ignores malformed flags', () => {
  const profile = {id:'books',name:'Books',keys:['title']};
  for (const manual of [true,false]) expect(loadProfiles([{...profile,manual}])).toEqual([{...profile,manual}]);
  expect(loadProfiles([{...profile,manual:'yes'}])).toEqual([profile]);
});
