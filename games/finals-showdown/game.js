/* Final Exam Showdown — pure state transitions followed by the DOM adapter.
   No libraries, network requests, inline handlers, or remotely loaded assets. */
(function (root) {
  'use strict';
  var DATA = root.SHOWDOWN_DATA, KEY = 'mrd-finals-showdown';
  var BANK = {};
  ['A', 'B'].forEach(function (b) {
    DATA.boards[b].forEach(function (r) { r.forEach(function (c) { c.forEach(function (q) { BANK[q.id] = q; }); }); });
    BANK[DATA.finals[b].id] = DATA.finals[b];
  });
  function integer(n) { return Number.isSafeInteger(n); }
  function bounded(n, low, high) { return integer(n) && n >= low && n <= high; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function cap(s, final, team) { return Math.max(s.teams[team].score, final ? 0 : (s.round + 1) * 500); }
  function shuffled(values, random) {
    var a = values.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function fresh(options, names, random) {
    random = random || Math.random;
    var s = { version: 1, phase: 'board', round: 0, options: clone(options),
      teams: names.map(function (name, i) { return { name: name.trim().slice(0, 24) || 'Team ' + (i + 1), score: 0, correct: 0, missed: 0 }; }),
      decks: [], bonuses: [], used: [[], []], control: 0, selected: 0, cursor: 0, active: null, final: null, scoresCollapsed: false };
    for (var r = 0; r < 2; r++) {
      var deck = [];
      for (var row = 0; row < 5; row++) for (var c = 0; c < 6; c++) {
        var b = options.board === 'Mixed' ? (random() < .5 ? 'A' : 'B') : options.board;
        deck.push(DATA.boards[b][r][c][row].id);
      }
      s.decks.push(deck);
      var eligible = Array.from({ length: 24 }, function (_, i) { return i + 6; });
      s.bonuses.push(options.bonus ? shuffled(eligible, random).slice(0, r + 1) : []);
    }
    s.finalId = DATA.finals[options.board === 'Mixed' ? (random() < .5 ? 'A' : 'B') : options.board].id;
    return s;
  }
  function open(s, index, now) {
    if (s.phase !== 'board' || !bounded(index, 0, 29) || s.used[s.round].indexOf(index) >= 0) return false;
    var bonus = s.bonuses[s.round].indexOf(index) >= 0;
    s.cursor = index; s.selected = s.control;
    s.active = { index: index, id: s.decks[s.round][index], bonus: bonus, team: s.control,
      stake: bonus ? null : BANK[s.decks[s.round][index]].value, draft: '', revealed: false,
      attempted: [], deadline: !bonus && s.options.timer ? now + 30000 : null };
    s.phase = bonus ? 'bonusWager' : 'clue'; return true;
  }
  function wager(s, amount, now) {
    if (s.phase !== 'bonusWager' || !bounded(amount, 0, cap(s, false, s.active.team))) return false;
    s.active.stake = amount; s.active.deadline = s.options.timer ? now + 30000 : null;
    s.phase = 'clue'; return true;
  }
  function reveal(s) {
    if (s.phase === 'clue') { s.active.revealed = true; s.active.deadline = null; return true; }
    if (s.phase === 'finalClue') { s.final.revealed = true; s.final.deadline = null; return true; }
    return false;
  }
  function cancel(s) {
    if (s.phase !== 'bonusWager' && !(s.phase === 'clue' && !s.active.revealed)) return false;
    s.active = null; s.phase = 'board'; return true;
  }
  function consume(s) {
    if (s.phase !== 'clue' || !s.active.revealed) return false;
    if (s.used[s.round].indexOf(s.active.index) < 0) s.used[s.round].push(s.active.index);
    s.active = null; s.phase = 'board'; return true;
  }
  function score(s, team, correct) {
    if (s.phase !== 'clue' || !s.active.revealed || !bounded(team, 0, s.teams.length - 1)) return false;
    var a = s.active;
    if (a.attempted.indexOf(team) >= 0 || (a.bonus && team !== a.team)) return false;
    a.attempted.push(team); s.selected = team;
    s.teams[team].score += (correct ? 1 : -1) * a.stake;
    s.teams[team][correct ? 'correct' : 'missed']++;
    if (correct) s.control = team;
    if (correct || a.bonus || s.teams.length === 1) consume(s);
    return true;
  }
  function advance(s) {
    if (s.phase !== 'board') return false;
    if (s.round === 0) { s.round = 1; s.cursor = 0; return true; }
    if (!s.options.final) { s.phase = 'results'; return true; }
    s.final = { id: s.finalId, drafts: s.teams.map(function () { return ''; }),
      caps: s.teams.map(function (_, i) { return cap(s, true, i); }), wagers: null,
      revealed: false, marks: s.teams.map(function () { return null; }), deadline: null };
    s.phase = 'finalWager'; return true;
  }
  function lockFinal(s, wagers, now) {
    if (s.phase !== 'finalWager' || wagers.length !== s.teams.length || !wagers.every(function (w, i) { return bounded(w, 0, s.final.caps[i]); })) return false;
    s.final.wagers = wagers.slice(); s.final.deadline = s.options.timer ? now + 30000 : null;
    s.phase = 'finalClue'; return true;
  }
  function markFinal(s, team, correct) {
    if (s.phase !== 'finalClue' || !s.final.revealed || !bounded(team, 0, s.teams.length - 1)) return false;
    var old = s.final.marks[team];
    if (old === correct) return false;
    if (old !== null) s.teams[team].score -= (old ? 1 : -1) * s.final.wagers[team];
    s.teams[team].score += (correct ? 1 : -1) * s.final.wagers[team];
    s.final.marks[team] = correct; return true;
  }
  function finish(s) {
    if (s.phase !== 'finalClue' || !s.final.marks.every(function (m) { return typeof m === 'boolean'; })) return false;
    s.phase = 'results'; return true;
  }
  function rankings(s) { return s.teams.map(function (t, i) { return { name: t.name, score: t.score, index: i }; }).sort(function (a, b) { return b.score - a.score || a.index - b.index; }); }
  function card(s) {
    if (s.phase === 'results') {
      var r = rankings(s), winners = r.filter(function (t) { return t.score === r[0].score; });
      return (winners.length > 1 ? 'Last game: tied winners' : 'Last winner: ' + r[0].name).slice(0, 40);
    }
    if (s.phase.indexOf('final') === 0) return 'Final Question · wagers & scores';
    return 'Round ' + (s.round + 1) + ' · ' + s.used[s.round].length + ' of 30 clues';
  }
  function valid(s) {
    try {
      if (!s || s.version !== 1 || ['board','bonusWager','clue','finalWager','finalClue','results'].indexOf(s.phase) < 0 || !bounded(s.round,0,1)) return false;
      if (!s.options || ['A','B','Mixed'].indexOf(s.options.board)<0 || !['bonus','timer','final'].every(function (k) { return typeof s.options[k] === 'boolean'; })) return false;
      if (!Array.isArray(s.teams) || !bounded(s.teams.length,1,8) || !s.teams.every(function (t) { return typeof t.name==='string' && t.name.length>0 && t.name.length<=24 && bounded(t.score,-100000000,100000000) && bounded(t.correct,0,60) && bounded(t.missed,0,60); })) return false;
      if (!bounded(s.control,0,s.teams.length-1) || !bounded(s.selected,0,s.teams.length-1) || !bounded(s.cursor,0,29) || typeof s.scoresCollapsed!=='boolean') return false;
      if (!Array.isArray(s.decks) || s.decks.length!==2 || !Array.isArray(s.used) || s.used.length!==2 || !Array.isArray(s.bonuses) || s.bonuses.length!==2) return false;
      for (var r=0;r<2;r++) {
        if (!Array.isArray(s.decks[r]) || s.decks[r].length!==30 || !s.decks[r].every(function (id,i) { return ['A','B'].some(function (b) { return id === DATA.boards[b][r][i%6][Math.floor(i/6)].id; }); })) return false;
        if (!Array.isArray(s.used[r]) || new Set(s.used[r]).size!==s.used[r].length || !s.used[r].every(function (i) { return bounded(i,0,29); })) return false;
        if (!Array.isArray(s.bonuses[r]) || s.bonuses[r].length!==(s.options.bonus?r+1:0) || new Set(s.bonuses[r]).size!==s.bonuses[r].length || !s.bonuses[r].every(function (i) { return bounded(i,6,29); })) return false;
      }
      if (['A-final','B-final'].indexOf(s.finalId)<0) return false;
      function deadline(d) { return d === null || (Number.isFinite(d) && d >= 0); }
      if (s.phase==='clue' || s.phase==='bonusWager') {
        var a=s.active;
        if (!a || !bounded(a.index,0,29) || a.id!==s.decks[s.round][a.index] || s.used[s.round].indexOf(a.index)>=0 || a.bonus!==(s.bonuses[s.round].indexOf(a.index)>=0) || !bounded(a.team,0,s.teams.length-1) || typeof a.revealed!=='boolean' || !deadline(a.deadline) || typeof a.draft!=='string') return false;
        if (!Array.isArray(a.attempted) || new Set(a.attempted).size!==a.attempted.length || !a.attempted.every(function(i){return bounded(i,0,s.teams.length-1);})) return false;
        if (s.phase==='bonusWager' ? (!a.bonus || a.stake!==null || a.revealed) : !bounded(a.stake,0,100000000)) return false;
      } else if (s.active!==null) return false;
      if (s.phase.indexOf('final')===0 || s.final) {
        var f=s.final, count=s.teams.length;
        if (!f || f.id!==s.finalId || !s.options.final || s.round!==1 || typeof f.revealed!=='boolean' || !deadline(f.deadline)) return false;
        if (![f.drafts,f.caps,f.marks].every(function(a){return Array.isArray(a)&&a.length===count;})) return false;
        if (!f.drafts.every(function(d){return typeof d==='string';}) || !f.caps.every(function(n){return bounded(n,0,100000000);}) || !f.marks.every(function(m){return m===null || typeof m==='boolean';})) return false;
        if (s.phase!=='finalWager' && (!Array.isArray(f.wagers) || f.wagers.length!==count || !f.wagers.every(function(w,i){return bounded(w,0,f.caps[i]);}))) return false;
        if (s.phase==='results' && !f.marks.every(function(m){return typeof m==='boolean';})) return false;
      }
      return true;
    } catch (_) { return false; }
  }
  root.SHOWDOWN_ENGINE = { fresh:fresh, open:open, wager:wager, reveal:reveal, cancel:cancel, consume:consume, score:score, advance:advance,
    lockFinal:lockFinal, markFinal:markFinal, finish:finish, rankings:rankings, card:card, valid:valid, cap:cap };
  if (!root.document) return;

  var doc=root.document, state=null, saved=null, screen='setup', tick=null, offered='', expiredAnnounced=false;
  var $=function(id){return doc.getElementById(id);};
  function node(tag, cls, text) { var el=doc.createElement(tag); if(cls) el.className=cls; if(text!==undefined) el.textContent=text; return el; }
  function button(text, cls, fn) { var b=node('button',cls,text); b.type='button'; b.addEventListener('click',fn); return b; }
  function announce(text) { $('announcer').textContent=text; }
  function number(n) { return n.toLocaleString('en-US'); }
  function problem(text) { $('storage-note').hidden=false; $('storage-note').textContent=text; }
  function persist() {
    if(!state) return;
    state.card=card(state); saved=clone(state);
    try { root.localStorage.setItem(KEY,JSON.stringify(state)); }
    catch (_) { problem('Saving is unavailable. You can keep playing, but a refresh may lose this game.'); }
  }
  function readSave() {
    try {
      var raw=root.localStorage.getItem(KEY);
      if(!raw) return;
      var parsed=JSON.parse(raw);
      if(valid(parsed)) saved=parsed;
      else problem('The saved game could not be read. Start a new showdown to replace it.');
    } catch (_) { problem('Saved progress is unavailable. You can still start a new game.'); }
  }
  function commit(fn) { if(fn()===false) return; persist(); render(); }
  function showScreen(next) { screen=next; doc.body.classList.toggle('playing',next==='play'); ['setup','play','results'].forEach(function(id){$(id).hidden=id!==next;}); }
  function closeStage() { if($('stage').open) $('stage').close(); clearInterval(tick); tick=null; }
  function openDialog(dialog) { if(!dialog.open) dialog.showModal(); }
  function utility(title, build) {
    var box=$('utility-content'); box.replaceChildren();
    var h=node('h2','',title); h.id='utility-title'; box.appendChild(h);
    var body=node('div','utility-copy'); box.appendChild(body); build(body);
    openDialog($('utility'));
  }
  function closeUtility() { $('utility').close(); }
  function setup() {
    closeStage(); showScreen('setup');
    $('resume').hidden=!saved;
    $('resume').textContent=saved && saved.phase==='results'?'View last results':'Resume game';
    $('save-summary').textContent=saved?card(saved)+' · saved on this device':'Progress is saved on this device.';
    $('title').setAttribute('tabindex','-1'); $('title').focus();
  }
  function nameInputs() {
    var old=Array.from($('team-names').querySelectorAll('input')).map(function(i){return i.value;});
    $('team-names').replaceChildren();
    for(var i=0;i<Number($('team-count').value);i++) {
      var label=node('label','','Team '+(i+1)); var input=node('input'); input.type='text'; input.maxLength=24;
      input.value=old[i]||'Team '+(i+1); input.id='team-name-'+i; input.autocomplete='off'; label.htmlFor=input.id;
      label.appendChild(input); $('team-names').appendChild(label);
    }
  }
  function begin(options,names) { state=fresh(options,names); offered=''; persist(); render(); $('round-title').focus(); }
  $('team-count').addEventListener('change',nameInputs);
  $('setup-form').addEventListener('submit',function(e){
    e.preventDefault();
    var options={board:doc.querySelector('input[name=board]:checked').value,timer:$('timer-option').checked,bonus:$('bonus-option').checked,final:$('final-option').checked};
    var names=Array.from($('team-names').querySelectorAll('input')).map(function(i){return i.value;});
    if(saved && saved.phase!=='results') {
      utility('Start a new showdown?',function(body){
        body.appendChild(node('p','','This replaces the saved game: '+card(saved)+'.'));
        var actions=node('div','actions'); actions.appendChild(button('Keep saved game','',closeUtility));
        actions.appendChild(button('Start new game','primary',function(){closeUtility();begin(options,names);})); body.appendChild(actions);
      });
    } else begin(options,names);
  });
  $('resume').addEventListener('click',function(){if(saved){state=clone(saved);offered='';render();}});
  $('pause-button').addEventListener('click',function(){persist();setup();});
  $('score-toggle').addEventListener('click',function(){state.scoresCollapsed=!state.scoresCollapsed;persist();renderScores();});
  $('reference-button').addEventListener('click',reference);
  $('advance-button').addEventListener('click',offerAdvance);
  $('new-game').addEventListener('click',setup);
  $('play-again').addEventListener('click',function(){begin(state.options,state.teams.map(function(t){return t.name;}));});

  function renderScores() {
    var box=$('scoreboard'); box.replaceChildren(); box.style.setProperty('--teams',state.teams.length);
    box.classList.toggle('collapsed',state.scoresCollapsed);
    $('score-toggle').setAttribute('aria-expanded',String(!state.scoresCollapsed));
    $('score-toggle').textContent=state.scoresCollapsed?'Show team scores':'Hide team scores';
    state.teams.forEach(function(t,i){
      var cardEl=node('div','score-card'+(i===state.control?' controlling':''));
      var choose=button(t.name,'team-control',function(){state.control=i;state.selected=i;persist();renderScores();$('scoreboard').querySelectorAll('.team-control')[i].focus();announce(t.name+' has control.');});
      choose.setAttribute('aria-pressed',String(i===state.control)); choose.setAttribute('aria-label',t.name+(i===state.control?', in control':', give control'));
      choose.appendChild(node('span','',i===state.control?'In control':'Choose team')); cardEl.appendChild(choose);
      [-100,100].forEach(function(delta,j){
        var adjust=button(delta<0?'−':'+','adjust',function(){
          if(!bounded(t.score+delta,-100000000,100000000)) return;
          t.score+=delta;persist();renderScores();announce(t.name+': '+number(t.score)+' points.');
          var next=$('scoreboard').querySelectorAll('.adjust')[i*2+j]; if(next) next.focus();
        });
        adjust.setAttribute('aria-label',(delta<0?'Subtract':'Add')+' 100 points '+(delta<0?'from ':'to ')+t.name);
        if(j===1) cardEl.appendChild(node('span','score-number'+(t.score<0?' negative':''),number(t.score)));
        cardEl.appendChild(adjust);
      });
      box.appendChild(cardEl);
    });
    $('control-hint').textContent='In control: '+state.teams[state.control].name;
  }
  function nextLabel() { return state.round===0?'Double Round →':state.options.final?'Final Question →':'See results →'; }
  function renderBoard() {
    $('board-label').textContent='Final Exam Showdown / '+(state.options.board==='Mixed'?'Mixed board':'Board '+state.options.board);
    $('round-title').textContent=state.round===0?'Round 1':'Double Round';
    $('board-progress').textContent=state.used[state.round].length+' / 30 clues played';
    $('advance-button').textContent=nextLabel();
    var board=$('board'); board.replaceChildren();
    DATA.categories[state.round].forEach(function(cat){var h=node('div','category',cat.name);h.appendChild(node('span','','UNIT '+cat.unit));board.appendChild(h);});
    if(state.used[state.round].indexOf(state.cursor)>=0) {
      var first=state.decks[state.round].findIndex(function(_,i){return state.used[state.round].indexOf(i)<0;});
      if(first>=0) state.cursor=first;
    }
    state.decks[state.round].forEach(function(id,i){
      var q=BANK[id],used=state.used[state.round].indexOf(i)>=0;
      var tile=button(used?'✓':number(q.value),'tile'+(used?' used':''),function(){commit(function(){return open(state,i,Date.now());});});
      tile.dataset.cell=String(i); tile.disabled=used; tile.tabIndex=!used&&i===state.cursor?0:-1;
      tile.setAttribute('aria-label',q.category+', '+q.value+' points'+(used?', used':''));
      tile.addEventListener('focus',function(){state.cursor=i;board.querySelectorAll('.tile').forEach(function(t){t.tabIndex=t===tile?0:-1;});persist();});
      tile.addEventListener('keydown',function(e){
        var step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-6,ArrowDown:6}[e.key];if(!step)return;e.preventDefault();
        var index=i;
        for(var j=0;j<30;j++) {
          index=(index+step+30)%30;
          var target=board.querySelector('[data-cell="'+index+'"]');
          if(!target.disabled){target.focus();return;}
        }
      });
      board.appendChild(tile);
    });
    renderScores();
  }
  function offerAdvance() {
    if(!state || state.phase!=='board') return;
    var remaining=30-state.used[state.round].length;
    utility(remaining?'Move on to the next stage?':'Board complete!',function(body){
      body.appendChild(node('p','',remaining?'This skips the '+remaining+' unused clues in this round. Scores carry forward.':'All 30 clues are played. Your scores carry forward.'));
      var a=node('div','actions');a.appendChild(button(remaining?'Keep playing':'Stay on board','',closeUtility));
      a.appendChild(button(nextLabel(),'primary',function(){closeUtility();commit(function(){return advance(state);});if(state.phase==='board')$('round-title').focus();}));body.appendChild(a);
    });
  }
  function render() {
    clearInterval(tick);tick=null;
    if(state.phase==='results'){closeStage();renderResults();return;}
    showScreen('play');renderBoard();
    if(state.phase==='board') {
      closeStage();
      var target=$('board').querySelector('[data-cell="'+state.cursor+'"]');if(target&&!target.disabled)target.focus();else $('advance-button').focus();
      if(state.used[state.round].length===30 && offered!==String(state.round)){offered=String(state.round);offerAdvance();}
    } else renderStage();
  }
  function stageHeading(title,tag) {
    var box=$('stage-content');box.replaceChildren();
    var top=node('div','modal-top'), h=node('h2','',title);h.id='stage-title';h.tabIndex=-1;
    top.appendChild(h);top.appendChild(node('span','clue-value',tag));box.appendChild(top);return box;
  }
  function formError(form,text) { var el=form.querySelector('.error');el.textContent=text; }
  function numericInput(value,max,labelText,onInput) {
    var label=node('label','',labelText),input=node('input');input.type='number';input.min='0';input.max=String(max);input.step='1';input.inputMode='numeric';input.required=true;input.value=value;
    input.addEventListener('input',function(){onInput(input.value);persist();});
    label.appendChild(node('small','','Whole points · 0 to '+number(max)));label.appendChild(input);return label;
  }
  function parseWager(text,max) { return /^\d+$/.test(text) && bounded(Number(text),0,max)?Number(text):null; }
  function renderWager(final) {
    var box=stageHeading(final?'Final Question · Place your wagers':'Bonus square!',final?'FINAL':'✦');
    box.appendChild(node('p','clue',final?'One last chemistry challenge. Set every wager before the clue appears.':state.teams[state.active.team].name+', this square is yours.'));
    box.appendChild(node('p','muted',final?'Category: multi-step stoichiometry. A correct answer adds your wager; a miss subtracts it.':'Your wager replaces the tile value. Only the team in control answers this clue.'));
    var form=node('form','wager-form');form.noValidate=true;
    if(final) state.teams.forEach(function(t,i){form.appendChild(numericInput(state.final.drafts[i],state.final.caps[i],t.name+' · '+number(t.score)+' points',function(v){state.final.drafts[i]=v;}));});
    else form.appendChild(numericInput(state.active.draft,cap(state,false,state.active.team),'Your wager',function(v){state.active.draft=v;}));
    var error=node('p','error');error.setAttribute('role','alert');form.appendChild(error);
    var submit=node('button','primary',final?'Lock wagers & show final':'Lock wager & show clue');submit.type='submit';form.appendChild(submit);
    form.addEventListener('submit',function(e){
      e.preventDefault();
      if(final) {
        var amounts=state.final.drafts.map(function(v,i){return parseWager(v,state.final.caps[i]);});
        if(amounts.some(function(v){return v===null;})){formError(form,'Enter a whole-number wager within each team’s range, including 0.');return;}
        commit(function(){return lockFinal(state,amounts,Date.now());});
      } else {
        var amount=parseWager(state.active.draft,cap(state,false,state.active.team));
        if(amount===null){formError(form,'Enter a whole-number wager within the displayed range, including 0.');return;}
        commit(function(){return wager(state,amount,Date.now());});
      }
    });
    box.appendChild(form);
    if(!final)box.appendChild(button('Back to board · Esc','',function(){commit(function(){return cancel(state);});}));
  }
  function renderStage() {
    var final=state.phase.indexOf('final')===0;
    if(state.phase==='bonusWager' || state.phase==='finalWager')renderWager(final);
    else renderClue(final);
    var scores=node('div','live-scores');scores.setAttribute('aria-label','Current team scores');
    state.teams.forEach(function(t,i){var item=node('div',i===state.control?'live-control':'');item.appendChild(node('span','',t.name));item.appendChild(node('strong','',number(t.score)));scores.appendChild(item);});
    $('stage-content').appendChild(scores);
    openDialog($('stage'));
    var input=$('stage-content').querySelector('input');
    if(input)input.focus();else $('stage-title').focus();
  }
  function timer(parent,record) {
    if(!state.options.timer || record.revealed)return;
    var wrap=node('div','timer-wrap'),bar=node('progress'),text=node('span','timer-text');bar.max=30;
    bar.setAttribute('aria-label','Time remaining');wrap.appendChild(bar);wrap.appendChild(text);parent.appendChild(wrap);
    expiredAnnounced=false;
    function update(){
      var seconds=Math.max(0,Math.ceil((record.deadline-Date.now())/1000));bar.value=seconds;text.textContent=seconds>0?seconds+' s':'Time’s up';
      text.classList.toggle('expired',seconds===0);
      if(seconds===0&&!expiredAnnounced){announce('Time is up. Finish your response, then reveal the answer.');expiredAnnounced=true;}
    }
    update();tick=setInterval(update,250);
  }
  function renderClue(final) {
    var record=final?state.final:state.active,q=BANK[record.id];
    var box=stageHeading(q.category,final?'FINAL':(record.bonus?'Wager ':'')+number(record.stake));
    box.appendChild(node('p','eyebrow',final?'All teams answer':'Unit '+q.unit+(record.bonus?' · '+state.teams[record.team].name+' only':'')));
    box.appendChild(node('p','clue clue-panel',q.question));timer(box,record);
    if(record.revealed) {
      var solution=node('div','solution');solution.appendChild(node('p','answer',q.answer));
      var steps=node('ol','steps');q.steps.forEach(function(s){steps.appendChild(node('li','',s));});solution.appendChild(steps);box.appendChild(solution);
      if(final)box.appendChild(node('p','muted','Mark every team. You may change a final judgment before showing results.'));
      else box.appendChild(node('p','muted','Teacher judges the response; accept sensible rounding. Number keys select a team.'));
      renderScoring(box,final);
    }
    var bottom=node('div','modal-bottom'),actions=node('div','actions');
    if(!record.revealed) {
      actions.appendChild(button('Show answer · Space','primary',function(){commit(function(){return reveal(state);});}));
      if(!final)actions.appendChild(button('Back · Esc','',function(){commit(function(){return cancel(state);});}));
    } else if(final) {
      var done=button('Show final scores →','primary',function(){commit(function(){return finish(state);});});
      done.disabled=state.final.marks.some(function(m){return m===null;});actions.appendChild(done);
    } else actions.appendChild(button('No one / Done →','',function(){commit(function(){return consume(state);});}));
    actions.appendChild(button('Reference','',reference));bottom.appendChild(actions);
    bottom.appendChild(node('p','',record.revealed?'Round scores may be adjusted on the board.':final?'Write each team’s answer before revealing.':'Say or write your answer before revealing.'));
    box.appendChild(bottom);
  }
  function renderScoring(parent,final) {
    var grid=node('div','scoring');
    state.teams.forEach(function(t,i){
      if(!final && state.active.bonus && state.active.team!==i)return;
      var row=node('div','scoring-row'+(state.selected===i?' selected':''));row.dataset.team=String(i);
      var stake=final?state.final.wagers[i]:state.active.stake;
      row.appendChild(node('strong','',(state.teams.length===1?'Your answer':(i+1)+'. '+t.name)+' · '+number(t.score)));
      var a=node('div','actions');
      [true,false].forEach(function(correct){
        var label=(state.teams.length===1?(correct?'Correct':'Missed'):(correct?'✓':'✗'))+' '+(correct?'+':'−')+number(stake);
        var b=button(label,correct?'correct':'missed',function(){
          var wasFinal=final;
          commit(function(){return wasFinal?markFinal(state,i,correct):score(state,i,correct);});
          announce(t.name+(correct?' correct. ':' missed. ')+number(t.score)+' points.');
          if(state.phase==='clue'||state.phase==='finalClue') {
            var next=$('stage-content').querySelector('[data-team="'+i+'"] button:not(:disabled)');if(next)next.focus();
          }
        });
        b.setAttribute('aria-label',t.name+': '+(correct?'correct, add ':'missed, subtract ')+stake+' points');
        if(final){b.disabled=state.final.marks[i]===correct;b.setAttribute('aria-pressed',String(state.final.marks[i]===correct));}
        else b.disabled=state.active.attempted.indexOf(i)>=0;
        a.appendChild(b);
      });
      row.appendChild(a);grid.appendChild(row);
    });parent.appendChild(grid);
  }
  function reference() {
    utility('Chemistry reference',function(body){
      body.appendChild(node('p','',DATA.conventions));
      body.appendChild(node('p','','Mole Map: A = particles ⇄ mol A; B = mol ⇄ g A; C = mole ratio; D = particles ⇄ mol B; E = mol ⇄ g B.'));
      var grid=node('div','reference-grid');Object.keys(DATA.masses).forEach(function(e){var cell=node('div');cell.appendChild(node('strong','',e));cell.appendChild(node('span','',DATA.masses[e].toFixed(2)));grid.appendChild(cell);});body.appendChild(grid);
      body.appendChild(node('p','','% yield = actual ÷ theoretical × 100. For limiting reactants, calculate the same product from both reactants; the smaller product amount wins.'));
      body.appendChild(button('Return to game','primary',closeUtility));
    });
  }
  function renderResults() {
    showScreen('results');var ranks=rankings(state),top=ranks[0].score,winners=ranks.filter(function(t){return t.score===top;});
    $('results-title').textContent=state.teams.length===1?'Review complete!':winners.length>1?'A shared victory!':winners[0].name+' wins!';
    $('results-detail').textContent=state.teams.length===1?'Your total: '+number(top)+' points':winners.map(function(t){return t.name;}).join(' & ')+' · '+number(top)+' points';
    $('ranking').replaceChildren();var rank=1;
    ranks.forEach(function(t,i){if(i&&t.score!==ranks[i-1].score)rank=i+1;var li=node('li');li.appendChild(node('span','',String(rank).padStart(2,'0')));li.appendChild(node('span','',t.name));li.appendChild(node('strong','',number(t.score)));$('ranking').appendChild(li);});
    var count=state.used[0].length+state.used[1].length;
    $('results-recap').textContent=count+' of 60 board clues played'+(state.final?' · Final completed':' · Final off')+'.'+(state.teams.length===1?' Board responses: '+state.teams[0].correct+' correct, '+state.teams[0].missed+' missed.':'');
    $('confetti').replaceChildren();
    if(!root.matchMedia('(prefers-reduced-motion: reduce)').matches)for(var i=0;i<24;i++){var p=node('i');p.style.setProperty('--x',(i*4.2)+'%');p.style.setProperty('--delay',(i%7*.09)+'s');$('confetti').appendChild(p);}
    $('results-title').focus();
  }
  $('stage').addEventListener('cancel',function(e){e.preventDefault();commit(function(){return cancel(state);});});
  doc.addEventListener('keydown',function(e){
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||$('utility').open||screen!=='play')return;
    if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
    if(!state)return;
    var record=state.phase==='clue'?state.active:state.phase==='finalClue'?state.final:null;
    if(record&&!record.revealed&&(e.key===' '||e.key==='Enter')) {
      // Enter on a different button keeps its normal action (e.g. Reference or Back).
      if(e.key==='Enter'&&e.target.tagName==='BUTTON')return;
      e.preventDefault();commit(function(){return reveal(state);});return;
    }
    if(record&&record.revealed&&/^[1-8]$/.test(e.key)) {
      var i=Number(e.key)-1;
      var row=$('stage-content').querySelector('[data-team="'+i+'"]');
      if(!row)return;e.preventDefault();state.selected=i;persist();
      $('stage-content').querySelectorAll('.scoring-row').forEach(function(r){r.classList.toggle('selected',r===row);});
      var b=row.querySelector('button:not(:disabled)');if(b)b.focus();
    }
  });
  nameInputs();readSave();setup();
})(typeof window!=='undefined'?window:this);
