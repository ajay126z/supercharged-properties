// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
vi.mock('obsidian', () => ({setIcon: () => {}}));
import { ViewPicker } from '../src/view-picker';
let picker: ViewPicker;
let change: ReturnType<typeof vi.fn>;
const options = () => [...document.querySelectorAll<HTMLButtonElement>('.pv-view-option')];
const key = (value: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {key:value,bubbles:true,cancelable:true}));
beforeEach(() => {
  document.body.replaceChildren();
  change=vi.fn();picker=new ViewPicker(document.body, change);
  picker.button.getBoundingClientRect=()=>({left:20,right:300,top:40,bottom:70,width:280,height:30} as DOMRect);
  picker.setChoices(Array.from({length:12},(_,i)=>({value:String(i),label:`View ${i+1}`})),'8');
});
afterEach(() => {picker.close(false);vi.unstubAllGlobals();});
it('opens below the bar with every choice inside a bounded scrolling list', () => {
  picker.button.click();const popup=document.querySelector<HTMLElement>('.pv-view-menu')!;
  expect(popup.style.top).toBe('74px');expect(popup.style.maxHeight).toBe('540px');
  expect(options()).toHaveLength(12);
  expect(options()[8].getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(options()[0]);
  options()[11].click();expect(change).toHaveBeenCalledWith('11');
  expect(document.querySelector('.pv-view-menu')).toBeNull();
  expect(document.activeElement).toBe(picker.button);
});
it('supports arrows, Home/End, typeahead, and Escape without selecting a view', () => {
  picker.button.focus();key('ArrowDown');key('End');expect(document.activeElement).toBe(options()[11]);
  key('ArrowUp');expect(document.activeElement).toBe(options()[10]);
  key('Home');key('ArrowDown');expect(document.activeElement).toBe(options()[1]);
  key('v');expect(document.activeElement).toBe(options()[0]);
  key('Escape');expect(change).not.toHaveBeenCalled();expect(document.activeElement).toBe(picker.button);
  expect(picker.button.getAttribute('aria-expanded')).toBe('false');
});
it('dismisses on outside interaction and Tab, and cleans up on view close', () => {
  const other=document.body.createEl('button');picker.button.click();
  other.dispatchEvent(new Event('pointerdown',{bubbles:true}));expect(document.querySelector('.pv-view-menu')).toBeNull();
  picker.button.click();key('Tab');expect(document.querySelector('.pv-view-menu')).toBeNull();
  picker.button.click();other.focus();expect(document.querySelector('.pv-view-menu')).toBeNull();
  picker.button.click();picker.close(false);window.dispatchEvent(new Event('resize'));
  expect(document.querySelector('.pv-view-menu')).toBeNull();
});
it('fits a narrow mobile viewport and resizes above the keyboard without flipping upward', () => {
  const viewport=Object.assign(new EventTarget(),{offsetLeft:0,offsetTop:0,width:320,height:260});
  vi.stubGlobal('visualViewport',viewport);
  picker.button.click();const popup=document.querySelector<HTMLElement>('.pv-view-menu')!;
  expect(popup.style.top).toBe('74px');expect(popup.style.maxHeight).toBe('178px');
  viewport.height=180;viewport.dispatchEvent(new Event('resize'));
  expect(popup.style.top).toBe('74px');expect(popup.style.maxHeight).toBe('98px');
  expect(parseFloat(popup.style.left)+parseFloat(popup.style.width)).toBeLessThanOrEqual(312);
});
it('keeps the open list and focus when counts refresh', () => {
  picker.button.click();key('ArrowDown');
  picker.setChoices([{value:'0',label:'First (2)'},{value:'1',label:'Second (3)'}],'1');
  expect(options()).toHaveLength(2);expect(document.activeElement).toBe(options()[1]);
  expect(picker.button.textContent).toBe('Second');
  expect(picker.button.title).toBe('Second (3)');
  expect(options()[1].getAttribute('aria-label')).toBe('Second (3)');
});

it('filters both sources, keeps counts separate, and opens a result with Enter', () => {
  picker.setChoices([{value:'all',label:'All properties (4)'},{value:'inline:profile:a',label:'Inline: Notes (2)'}],'all');
  picker.button.click();
  expect(document.querySelectorAll('.pv-view-group')).toHaveLength(2);
  const input=document.querySelector<HTMLInputElement>('.pv-view-find input')!;
  input.focus(); input.value='NOTES'; input.dispatchEvent(new Event('input'));
  expect(options()).toHaveLength(1);
  expect(options()[0].querySelector('.pv-option-name')?.textContent).toBe('Notes');
  expect(options()[0].querySelector('.pv-option-count')?.textContent).toBe('2');
  key('Enter');expect(change).toHaveBeenCalledWith('inline:profile:a');
});
it('keeps the touch sheet above the keyboard and removes the backdrop on dismissal', () => {
  const viewport=Object.assign(new EventTarget(),{offsetLeft:0,offsetTop:0,width:360,height:650});
  vi.stubGlobal('visualViewport',viewport);
  document.body.classList.add('is-mobile');
  picker.button.click();
  const sheet=document.querySelector<HTMLElement>('.pv-view-menu.is-sheet')!;
  viewport.height=274;viewport.dispatchEvent(new Event('resize'));
  expect(sheet.style.top).toBe('58px');
  expect(sheet.style.maxHeight).toBe('208px');
  viewport.height=650;viewport.dispatchEvent(new Event('resize'));
  expect(sheet.style.top).toBe('74px');
  document.querySelector('.pv-picker-shade')!.dispatchEvent(new Event('pointerdown',{bubbles:true}));
  expect(document.querySelector('.pv-picker-shade')).toBeNull();
  document.body.classList.remove('is-mobile');
});

it('keeps the focused option inside the list when a keyboard reduces available space', () => {
  picker.button.click();
  const list=document.querySelector<HTMLElement>('.pv-view-options')!;
  const last=options().at(-1)!;
  Object.defineProperties(last,{offsetTop:{value:300},offsetHeight:{value:40}});
  Object.defineProperty(list,'clientHeight',{value:360,configurable:true});
  key('End');
  expect(document.activeElement).toBe(last);
  Object.defineProperty(list,'clientHeight',{value:120});
  window.dispatchEvent(new Event('resize'));
  expect(list.scrollTop).toBe(220);
});

it('anchors the mobile picker below the sidebar header and clears native controls on resize', () => {
  document.body.classList.add('is-mobile');
  try {
    vi.stubGlobal('innerHeight',800);
    vi.stubGlobal('innerWidth',390);
    const pane=document.body.createDiv({cls:'pv-view'});
    const header=pane.createDiv({cls:'pv-header'});
    header.append(picker.button);
    header.getBoundingClientRect=()=>({bottom:112} as DOMRect);
    let bottom=700;
    pane.getBoundingClientRect=()=>({left:60,right:390,width:330,height:bottom-60,bottom} as DOMRect);
    picker.button.click();
    const menu=document.querySelector<HTMLElement>('.pv-view-menu')!;
    expect(menu.style.bottom).toBe('');
    expect(menu.style.top).toBe('116px');
    expect(menu.style.left).toBe('68px');
    expect(menu.style.width).toBe('314px');
    expect(menu.style.maxHeight).toBe('576px');
    bottom=800;
    window.dispatchEvent(new Event('resize'));
    expect(menu.style.maxHeight).toBe('620px');
    options()[11].click();
    expect(change).toHaveBeenCalledWith('11');
  } finally {
    document.body.classList.remove('is-mobile');
  }
});
