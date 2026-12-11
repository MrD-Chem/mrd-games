/* Run from this folder: osascript -l JavaScript tests.js
   Uses JavaScriptCore only. No browser, server or external dependency. */
ObjC.import('Foundation');
function read(name) { return ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(name,$.NSUTF8StringEncoding,null)); }
var window = {};
eval(read('data.js'));
eval(read('game.js'));
var E=window.SHOWDOWN_ENGINE, passes=0;
function assert(ok,message){if(!ok)throw new Error(message);passes++;}
function options(board,bonus,final,timer){return {board:board||'A',bonus:!!bonus,final:!!final,timer:!!timer};}
function snapshot(s){var t=JSON.parse(JSON.stringify(s));assert(E.valid(t),'save validation at '+s.phase);return t;}
var s=E.fresh(options('Mixed',true,true,true),['Alpha','Beta']);
assert(E.valid(s),'fresh save valid');
assert(s.bonuses[0].length===1&&s.bonuses[1].length===2,'bonus counts');
assert(s.bonuses.every(function(a){return a.every(function(n){return n>=6;});}),'no low-row bonuses');
assert(s.decks.every(function(a){return a.length===30;}),'full mixed decks');
var stable=JSON.stringify(s.decks);s=snapshot(s);assert(JSON.stringify(s.decks)===stable,'mixed choices persist');
assert(!E.open(s,-1,1000),'invalid cell rejected');
assert(E.open(s,0,1000),'open clue');assert(s.active.deadline===31000,'timer deadline');
s=snapshot(s);assert(s.active.deadline===31000,'deadline persists');
assert(!E.score(s,0,true),'cannot score unrevealed clue');assert(E.cancel(s),'escape before reveal');assert(s.used[0].length===0,'escape preserves unused tile');
E.open(s,0,1000);E.reveal(s);assert(!E.cancel(s),'escape cannot discard revealed clue');
assert(E.score(s,0,false),'miss scores');assert(s.teams[0].score===-100&&s.phase==='clue','miss allows another team');
assert(!E.score(s,0,false),'duplicate miss ignored');
s=snapshot(s);assert(E.score(s,1,true),'another team correct');assert(s.teams[1].score===100&&s.control===1&&s.used[0].length===1,'correct score and control');
assert(!E.open(s,0,1000),'used clue cannot reopen');
var bi=s.bonuses[0][0];E.open(s,bi,1000);assert(s.phase==='bonusWager','bonus hidden until opened');assert(s.active.deadline===null,'no timer while wagering');
assert(E.cap(s,false,1)===500,'low-score bonus limit');assert(!E.wager(s,501,1000)&&!E.wager(s,-1,1000)&&!E.wager(s,1.5,1000),'invalid bonus wagers');
s.active.draft='500';s=snapshot(s);E.wager(s,500,1000);E.reveal(s);assert(!E.score(s,0,true),'only control team scores bonus');E.score(s,1,false);assert(s.teams[1].score===-400,'bonus wager replaces tile');
E.advance(s);assert(s.round===1,'advance early to round 2');s=snapshot(s);s.teams[0].score=2200;assert(E.cap(s,false,0)===2200,'high-score bonus limit');
E.advance(s);assert(s.phase==='finalWager'&&s.final.caps[0]===2200&&s.final.caps[1]===0,'final caps including negative score');
s.final.drafts=['2000','0'];s=snapshot(s);assert(!E.lockFinal(s,[2201,0],2000),'excess final wager rejected');assert(E.lockFinal(s,[2000,0],2000),'valid final wagers');
s=snapshot(s);assert(!E.markFinal(s,0,true),'cannot score final before reveal');E.reveal(s);assert(!E.finish(s),'must mark every team');
E.markFinal(s,0,true);assert(s.teams[0].score===4200,'final correct');assert(!E.markFinal(s,0,true),'final duplicate ignored');E.markFinal(s,0,false);assert(s.teams[0].score===200,'revised final reverses previous judgment');
E.markFinal(s,1,false);s=snapshot(s);assert(E.finish(s),'finish final');s=snapshot(s);assert(E.card(s).length<=40,'progress card length');assert(E.rankings(s)[0].name==='Alpha','ranking');
var solo=E.fresh(options('B',false,false,false),['Solo']);
assert(solo.bonuses[0].length===0,'bonus off');E.open(solo,0,0);assert(solo.active.deadline===null,'timer off');E.reveal(solo);E.score(solo,0,false);assert(solo.phase==='board'&&solo.teams[0].missed===1,'solo miss consumes tile');
E.advance(solo);E.advance(solo);assert(solo.phase==='results'&&solo.final===null,'final off');snapshot(solo);
var tied=E.fresh(options(),['A','B']);E.advance(tied);E.advance(tied);assert(E.card(tied)==='Last game: tied winners','tie progress');
var all=E.fresh(options(),['A']);
for(var r=0;r<2;r++){for(var i=0;i<30;i++){assert(E.open(all,i,0),'all cells open');E.reveal(all);E.consume(all);}assert(all.used[r].length===30,'all used');E.advance(all);}
assert(all.phase==='results','complete boards finish');snapshot(all);
var corrupt=JSON.parse(JSON.stringify(all));corrupt.decks[0][0]='missing';assert(!E.valid(corrupt),'bad clue id rejected');
corrupt=JSON.parse(JSON.stringify(all));corrupt.teams[0].score='12';assert(!E.valid(corrupt),'invalid score rejected');
assert(!E.valid({version:1})&&!E.valid(null),'truncated saves rejected');

// Cross-check every equation and mass against the supplied chemistry engine.
var chemPath='../../../mrd-notes/survival-guide/assets/chem.js';
// The game folder is three levels below sites; mrd-notes is its sibling repo.
eval(read(chemPath));
var D=window.SHOWDOWN_DATA;
['A','B'].forEach(function(b){
  var clues=[];D.boards[b].forEach(function(r){r.forEach(function(c){clues=clues.concat(c);});});clues.push(D.finals[b]);
  clues.forEach(function(q){
    if(q.equation){var parsed=window.Chem.parseEquation(q.equation);var coefs=parsed.reactants.concat(parsed.products).map(function(t){return t.coef;});assert(window.Chem.atomTally(q.equation,coefs).balanced,'Chem equation '+q.id);}
    q.checks.forEach(function(c){var expression=c.expression.replace(/M\("([^"]+)"\)/g,function(_,formula){return String(window.Chem.molarMass(formula).total);}).replace(/\b(min|max)\(/g,'Math.$1(');var computed=eval(expression);assert(Math.abs(computed-c.value)<=Math.max(1e-10,Math.abs(c.value)*1e-12),'Chem numeric '+q.id);});
  });
});
[['CaBr2','Calcium bromide'],['Li3N','Lithium nitride'],['(NH4)2SO4','Ammonium sulfate'],['FeCl2','Iron (II) chloride'],['Cr(NO3)3','Chromium (III) nitrate'],['K2S','Potassium sulfide'],['Mg3P2','Magnesium phosphide'],['Ca(C2H3O2)2','Calcium acetate'],['Cu2O','Copper (I) oxide'],['Co2(SO4)3','Cobalt (III) sulfate']].forEach(function(pair){assert(window.Chem.nameIonic(pair[0])===pair[1],'ionic name '+pair[0]);});

// Minimal DOM adapter exercises real handlers without opening a browser.
var listeners={},elements={},storage={},intervals={},nextInterval=1,storageBroken=false;
function Element(tag){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.dataset={};this.attrs={};this.className='';this.style={setProperty:function(){}};this.hidden=false;this.disabled=false;this.value='';this.checked=false;this.open=false;this._text='';
  var self=this;this.classList={toggle:function(cls,on){var a=self.className.split(' ').filter(Boolean),i=a.indexOf(cls);if(on===undefined)on=i<0;if(on&&i<0)a.push(cls);if(!on&&i>=0)a.splice(i,1);self.className=a.join(' ');}};
}
Object.defineProperty(Element.prototype,'textContent',{get:function(){return this._text+this.children.map(function(c){return c.textContent;}).join('');},set:function(v){this._text=String(v);this.children=[];}});
Element.prototype.appendChild=function(c){this.children.push(c);return c;};
Element.prototype.replaceChildren=function(){this.children=[];this._text='';};
Element.prototype.setAttribute=function(k,v){this.attrs[k]=String(v);};
Element.prototype.addEventListener=function(k,f){(this.listeners[k]||(this.listeners[k]=[])).push(f);};
Element.prototype.fire=function(k,extra){var ev={target:this,preventDefault:function(){}};Object.keys(extra||{}).forEach(function(p){ev[p]=extra[p];});(this.listeners[k]||[]).forEach(function(f){f(ev);});};
Element.prototype.focus=function(){document.activeElement=this;this.fire('focus');};
Element.prototype.showModal=function(){this.open=true;};Element.prototype.close=function(){this.open=false;};
function match(el,selector){
  if(selector==='input')return el.tagName==='INPUT';
  if(selector==='button:not(:disabled)')return el.tagName==='BUTTON'&&!el.disabled;
  if(selector==='button')return el.tagName==='BUTTON';
  if(selector[0]==='.')return el.className.split(' ').indexOf(selector.slice(1))>=0;
  var d=selector.match(/^\[data-(cell|team)="(\d+)"\]$/);if(d)return el.dataset[d[1]]===d[2];
  return false;
}
Element.prototype.querySelectorAll=function(sel){var out=[];this.children.forEach(function(c){if(match(c,sel))out.push(c);out=out.concat(c.querySelectorAll(sel));});return out;};
Element.prototype.querySelector=function(sel){var split=sel.indexOf(' ');if(split>0){var parent=this.querySelector(sel.slice(0,split));return parent&&parent.querySelector(sel.slice(split+1));}return this.querySelectorAll(sel)[0]||null;};
function findId(el,id){if(el.id===id)return el;for(var i=0;i<el.children.length;i++){var found=findId(el.children[i],id);if(found)return found;}return null;}
var document={body:new Element('body'),createElement:function(tag){return new Element(tag);},getElementById:function(id){if(elements[id])return elements[id];var keys=Object.keys(elements);for(var i=0;i<keys.length;i++){var found=findId(elements[keys[i]],id);if(found)return found;}return null;},querySelector:function(sel){if(sel==='input[name=board]:checked')return {value:'A'};return null;},addEventListener:function(k,f){listeners[k]=f;}};
var html=read('index.html'),idPattern=/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g,matchId;
while((matchId=idPattern.exec(html)))elements[matchId[2]]=new Element(matchId[1]);
elements['team-count'].value='2';['timer-option','bonus-option','final-option'].forEach(function(id){elements[id].checked=true;});
window.document=document;window.matchMedia=function(){return {matches:true};};
window.localStorage={getItem:function(k){return storage[k]||null;},setItem:function(k,v){if(storageBroken)throw new Error('storage blocked');storage[k]=v;}};
function setInterval(fn){var id=nextInterval++;intervals[id]=fn;return id;}function clearInterval(id){delete intervals[id];}
eval(read('game.js'));
function savedState(){return JSON.parse(storage['mrd-finals-showdown']);}
function clickText(container,text){var b=container.querySelectorAll('button').filter(function(b){return b.textContent.indexOf(text)>=0;})[0];assert(!!b,'button exists: '+text);b.fire('click');}
elements['setup-form'].fire('submit');assert(!elements.play.hidden,'setup starts play');assert(elements.board.querySelectorAll('.tile').length===30,'DOM board has 30 cells');
elements.board.querySelector('[data-cell="0"]').fire('keydown',{key:'ArrowRight'});assert(document.activeElement.dataset.cell==='1','arrow navigation');
elements.board.querySelector('[data-cell="0"]').fire('click');assert(elements.stage.open,'clue modal opens');
listeners.keydown({key:' ',target:elements['stage-content'],preventDefault:function(){}});assert(savedState().active.revealed,'Space reveals');
listeners.keydown({key:'2',target:elements['stage-content'],preventDefault:function(){}});assert(savedState().selected===1,'number selects scoring team');
var rows=elements['stage-content'].querySelectorAll('.scoring-row');rows[1].querySelectorAll('button')[0].fire('click');assert(savedState().teams[1].score===100&&!elements.stage.open,'DOM correct scores and closes');
elements.scoreboard.querySelectorAll('.adjust')[0].fire('click');assert(savedState().teams[0].score===-100,'manual correction');
elements['score-toggle'].fire('click');assert(savedState().scoresCollapsed,'scoreboard collapse saves');
var bonus=savedState().bonuses[0][0];elements.board.querySelector('[data-cell="'+bonus+'"]').fire('click');
var input=elements['stage-content'].querySelector('input');input.value='501';input.fire('input');elements['stage-content'].children.filter(function(c){return c.tagName==='FORM';})[0].fire('submit');assert(savedState().phase==='bonusWager','bad wager stays on form');
input.value='100';input.fire('input');elements['stage-content'].children.filter(function(c){return c.tagName==='FORM';})[0].fire('submit');assert(savedState().phase==='clue'&&savedState().active.stake===100,'bonus form submits');
elements.stage.fire('cancel');assert(savedState().phase==='board'&&savedState().used[0].length===1,'Esc returns unrevealed bonus unused');
elements['pause-button'].fire('click');assert(!elements.setup.hidden,'save and setup');elements.resume.fire('click');assert(!elements.play.hidden&&savedState().teams[1].score===100,'resume preserves scores');
elements['advance-button'].fire('click');clickText(elements['utility-content'],'Double Round');assert(savedState().round===1,'early advance confirmation');
elements['advance-button'].fire('click');clickText(elements['utility-content'],'Final Question');
var finalInputs=elements['stage-content'].querySelectorAll('input');finalInputs.forEach(function(i){i.value='0';i.fire('input');});
elements['stage-content'].children.filter(function(c){return c.tagName==='FORM';})[0].fire('submit');clickText(elements['stage-content'],'Show answer');
elements['stage-content'].querySelectorAll('.scoring-row')[0].querySelectorAll('button')[0].fire('click');
elements['stage-content'].querySelectorAll('.scoring-row')[1].querySelectorAll('button')[1].fire('click');clickText(elements['stage-content'],'Show final scores');assert(!elements.results.hidden&&savedState().phase==='results','DOM complete final and results');
assert(elements.confetti.children.length===0,'reduced motion suppresses confetti');
storageBroken=true;elements['play-again'].fire('click');assert(!elements['storage-note'].hidden&&!elements.play.hidden,'blocked storage still playable');
console.log('PASS: '+passes+' JavaScript assertions; state transitions, reload snapshots, chemistry engine cross-checks, and DOM interaction flow.');
