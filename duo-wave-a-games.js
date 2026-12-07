(function(){
'use strict';
const WGR=window.DUO_GAME_RULES;
if(!WGR)throw new Error('DUO first-party classic game rules did not load.');
const waveGames=Object.create(null);
function register(game){if(!game||typeof game.id!=='string'||typeof game.mount!=='function'||waveGames[game.id])throw new Error('Invalid or duplicate Wave A DUO game registration.');waveGames[game.id]=game;}

// Deterministic, rules-aware bot policies are kept separate from DOM rendering so
// they can be regression-tested without a browser. Every policy evaluates legal
// actions supplied by the same rules module used by the live game.
function backgammonPips(state,side){
 let total=state.bar[side-1]*25;
 for(let i=0;i<24;i++){
  const n=side===1?Math.max(0,state.points[i]):-Math.min(0,state.points[i]);
  total+=n*(side===1?i+1:24-i);
 }
 return total;
}
function evaluateBackgammon(state,side,rules){
 const me=side-1,other=1-me,otherSide=3-side;
 if(state.off[me]>=15)return 1000000;
 if(state.off[other]>=15)return -1000000;
 let score=(backgammonPips(state,otherSide)-backgammonPips(state,side))*.085;
 score+=(state.off[me]-state.off[other])*13;
 score+=(state.bar[other]-state.bar[me])*8.5;
 let ownMade=0,ownBlots=0,prime=0;
 const made=[];
 for(let i=0;i<24;i++){
  const own=side===1?Math.max(0,state.points[i]):-Math.min(0,state.points[i]);
  const enemy=side===1?Math.max(0,-state.points[i]):Math.max(0,state.points[i]);
  if(own>=2){ownMade++;made[i]=true;const home=side===1?i<=5:i>=18;score+=home?2.8:2.0;}
  else made[i]=false;
  if(own===1){
   ownBlots++;
   let hitDice=0;
   for(let die=1;die<=6;die++)if(rules.backgammonSingleMoves(state.points,state.bar,state.off,otherSide,die).some(m=>m.to===i))hitDice++;
   score-=hitDice*(side===1&&i<=5||side===2&&i>=18?1.7:1.25);
  }
  if(enemy>=2)score-=.35;
 }
 // Reward connected made points, with a little extra for useful blocking primes.
 let run=0,bestRun=0;
 for(let i=0;i<24;i++){
  if(made[i]){run++;bestRun=Math.max(bestRun,run);}else run=0;
 }
 prime=Math.max(0,bestRun-1);
 score+=prime*1.35+ownMade*.15-ownBlots*.1;
 return score;
}
function backgammonBotChoice(state,side,moves,rules){
 if(!state||![1,2].includes(side)||!Array.isArray(moves)||!moves.length)return null;
 let best=null,bestScore=-Infinity;
 for(const move of moves){
  const after=rules.backgammonApplyMove(state,side,move);if(!after)continue;
  let score=evaluateBackgammon(after,side,rules);
  const remaining=state.dice.slice(),dieAt=remaining.indexOf(move.die);if(dieAt>=0)remaining.splice(dieAt,1);
  if(remaining.length){
   const nextMoves=rules.backgammonLegalMoves(after,side,remaining);
   let bestReply=-Infinity;
   for(const reply of nextMoves){const afterReply=rules.backgammonApplyMove(after,side,reply);if(afterReply)bestReply=Math.max(bestReply,evaluateBackgammon(afterReply,side,rules));}
   if(bestReply>-Infinity)score=score*.58+bestReply*.42;
  }
  if(score>bestScore+1e-9||(Math.abs(score-bestScore)<=1e-9&&(!best||move.from<best.from||move.from===best.from&&move.to<best.to))){bestScore=score;best=move;}
 }
 return best;
}
function allPassingMoves(board,side,hand,rules){
 const out=[];
 for(let card=0;card<hand.length;card++)for(let from=0;from<25;from++)for(const move of rules.passingMoves(board,side,hand,card,from))out.push(move);
 return out;
}
function passingMoveWins(board,move,side){
 const piece=board[move.from],target=board[move.to];
 return Math.abs(target)===2||(side===1&&piece===2&&move.to===2)||(side===2&&piece===-2&&move.to===22);
}
function passingBotChoice(state,rules){
 if(!state||!Array.isArray(state.board)||!Array.isArray(state.hands)||state.hands.length!==2)return null;
 const moves=allPassingMoves(state.board,2,state.hands[1],rules);
 let best=null,bestScore=-Infinity;
 for(const move of moves){
  const piece=state.board[move.from],target=state.board[move.to],next=state.board.slice();
  next[move.from]=0;next[move.to]=piece;
  if(passingMoveWins(state.board,move,2))return move;
  const ownMaster=next.indexOf(-2),enemyMaster=next.indexOf(2);
  const ownProgress=ownMaster>=0?Math.floor(ownMaster/5):0;
  const enemyRow=enemyMaster>=0?Math.floor(enemyMaster/5):0;
  const moveProgress=Math.floor(move.to/5)-Math.floor(move.from/5);
  let score=(piece===-2?moveProgress*10:moveProgress*1.7)+(target===1?5.5:0);
  score+=ownProgress*2.2;
  // Losing a student is preferable to exposing the Master, but capturing the
  // enemy Master is an immediate win handled above.
  if(piece===-2&&ownProgress<4)score+=1.2;
  if(enemyRow<=1)score-=4.5;
  const reply=allPassingMoves(next,1,state.hands[0],rules);
  const winningReply=reply.some(m=>passingMoveWins(next,m,1));
  if(winningReply)score-=100000;
  // Prefer reducing the opponent's useful mobility when all else is equal.
  score-=reply.length*.025;
  if(score>bestScore+1e-9||(Math.abs(score-bestScore)<=1e-9&&(!best||move.card<best.card||move.card===best.card&&(move.from<best.from||move.from===best.from&&move.to<best.to)))){bestScore=score;best=move;}
 }
 return best;
}
function shapePlacements(board,rules){
 const out=[];
 for(const shape of ['L','I'])for(let orientation=0;orientation<(shape==='L'?4:2);orientation++)for(let row=0;row<6;row++)for(let col=0;col<6;col++){
  const cells=rules.shapeLockCells(shape,orientation,row,col);
  if(cells.length===3&&cells.every(i=>board[i]===0))out.push({shape,orientation,row,col,cells});
 }
 return out;
}
function shapeScoringMoves(board,side,rules){
 const before=rules.shapeLockScore(board)[side-1],out=[];
 for(const move of shapePlacements(board,rules)){
  const next=board.slice();move.cells.forEach(i=>next[i]=side);
  const gain=rules.shapeLockScore(next)[side-1]-before;
  if(gain>0)out.push({cells:move.cells,gain,win:rules.shapeLockScore(next)[side-1]>=3});
 }
 return out;
}
function shapePotential(board,side){
 let value=0;
 for(let r=0;r<5;r++)for(let c=0;c<5;c++){
  const cells=[r*6+c,r*6+c+1,(r+1)*6+c,(r+1)*6+c+1],own=cells.filter(i=>board[i]===side).length,enemy=cells.some(i=>board[i]===3-side);
  if(!enemy&&own>=2)value+=own===3?2.5:1;
 }
 return value;
}
function shapeLockBotChoice(state,rules){
 if(!state||!Array.isArray(state.board)||state.board.length!==36)return null;
 const options=shapePlacements(state.board,rules),before=rules.shapeLockScore(state.board),opponentOptions=shapeScoringMoves(state.board,1,rules);
 let best=null,bestScore=-Infinity;
 for(const move of options){
  const next=state.board.slice();move.cells.forEach(i=>next[i]=2);
  const after=rules.shapeLockScore(next),gain=after[1]-before[1];
  const surviving=opponentOptions.filter(option=>!option.cells.some(id=>move.cells.includes(id)));
  const winningThreats=surviving.filter(option=>option.win).length;
  let adjacency=0;
  for(const id of move.cells){const row=Math.floor(id/6),col=id%6;for(const[dr,dc]of [[1,0],[-1,0],[0,1],[0,-1]]){const r=row+dr,c=col+dc;if(r>=0&&r<6&&c>=0&&c<6&&next[r*6+c]===2)adjacency++;}}
  const center=move.cells.reduce((sum,id)=>sum+Math.abs(Math.floor(id/6)-2.5)+Math.abs(id%6-2.5),0);
  let score=gain*1000-winningThreats*24000-surviving.length*42+shapePotential(next,2)*24+adjacency*.22-center*.035;
  if(after[1]>=3)score+=1000000;
  // Explicitly reward a move that removes every existing opponent scoring line.
  if(opponentOptions.length>0&&surviving.length===0)score+=1200;
  if(score>bestScore+1e-9||(Math.abs(score-bestScore)<=1e-9&&(!best||move.row<best.row||move.row===best.row&&move.col<best.col))){bestScore=score;best=move;}
 }
 return best;
}
function pyramidAvailable(layers,side,reserve,rules){
 const out=[];if(reserve[side-1]<=0)return out;
 for(let layer=0;layer<4;layer++){const size=rules.PYRAMID_SIZES[layer];for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(rules.pyramidCanPlace(layers,layer,row,col))out.push({layer,row,col});}
 return out;
}
function pyramidBotChoice(state,rules){
 const options=pyramidAvailable(state.layers,2,state.reserve,rules);let best=null,bestScore=-Infinity;
 for(const move of options){
  const next=state.layers.map(layer=>layer.slice()),size=rules.PYRAMID_SIZES[move.layer];next[move.layer][move.row*size+move.col]=2;
  let score=move.layer*100;
  if(move.layer===3)return move;
  if(rules.pyramidHasSquare(next,2))score+=35;
  // Every newly supported upper cell becomes an immediate choice for the
  // opponent, who moves next. Prefer placements that do not hand them fresh
  // high-level options unless the placement itself advances our own stack.
  const countUpperOptions=layers=>{
   let count=0;
   for(let layer=1;layer<4;layer++){const size=rules.PYRAMID_SIZES[layer];for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(rules.pyramidCanPlace(layers,layer,row,col))count++;}
   return count;
  };
  score+=(countUpperOptions(state.layers)-countUpperOptions(next))*4.2;
  score+=(state.reserve[1]<=3?move.layer*.8:0);
  if(score>bestScore+1e-9||(Math.abs(score-bestScore)<=1e-9&&(!best||move.layer>best.layer||move.layer===best.layer&&(move.row<best.row||move.row===best.row&&move.col<best.col)))){bestScore=score;best=move;}
 }
 return best;
}
function pyramidBotRecall(layers,side,rules){
 const options=[];
 for(let layer=0;layer<4;layer++){const size=rules.PYRAMID_SIZES[layer];for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(layers[layer][row*size+col]===side&&rules.pyramidCanRemove(layers,layer,row,col)){
  let supportUse=0;
  if(layer<3){const upperSize=rules.PYRAMID_SIZES[layer+1];for(const[r,c]of [[row-1,col-1],[row-1,col],[row,col-1],[row,col]])if(r>=0&&c>=0&&r<upperSize&&c<upperSize){const upper=layers[layer+1][r*upperSize+c];if(!upper)supportUse++;}}
  const center=Math.abs(row-(size-1)/2)+Math.abs(col-(size-1)/2);
  options.push({layer,row,col,score:supportUse*10+center});
 }}
 options.sort((a,b)=>a.score-b.score||a.layer-b.layer||a.row-b.row||a.col-b.col);
 return options[0]?{layer:options[0].layer,row:options[0].row,col:options[0].col}:null;
}
const waveBots=Object.freeze({backgammonChoice:backgammonBotChoice,passingChoice:passingBotChoice,shapeLockChoice:shapeLockBotChoice,pyramidChoice:pyramidBotChoice,pyramidRecall:pyramidBotRecall});

register({id:'backgammon',title:'Backgammon',cat:'board',mode:'versus',icon:'🎲',genre:'Dice racing and blocking',featured:true,desc:'Race all fifteen checkers home, make points, hit blots and bear off before your opponent.',rules:'Standard two-player backgammon without the doubling cube. Each player has fifteen checkers. Player 1 moves toward point 1 and bears off from points 1-6; Player 2 moves toward point 24 and bears off from points 19-24. Roll two dice and use both when possible. Doubles give four moves. A point with two or more opposing checkers is blocked. A lone opposing checker is a blot: landing there hits it to the bar. Checkers on the bar must re-enter in the opponent’s home board before any other checker can move. You may bear off only after all your checkers are in your home board and none are on the bar. If only one die can be used, use the higher die when possible. First to bear off all fifteen checkers wins. There is no doubling cube in this edition.',mount(root,api){
 const base=WGR.backgammonInitial();let state={...base,turn:api.firstPlayer,dice:[],over:false,winner:null,moves:0};const stats=el('div','scoreline'),board=el('div','backgammon-board'),note=el('div','game-note'),actions=gameWrap(root);actions.classList.add('bg-actions');root.append(stats,note,board,actions);
 const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn);
 const legal=()=>WGR.backgammonLegalMoves(state,state.turn,state.dice);
 const pointName=i=>i===-1?'Bar':i===-2?'Off':String(state.turn===1?24-i:i+1);
 function render(){stats.replaceChildren();stats.append(scoreCard('P1 bar/off',`${state.bar[0]} / ${state.off[0]}`),scoreCard('P2 bar/off',`${state.bar[1]} / ${state.off[1]}`),scoreCard('Dice',state.dice.length?state.dice.join(' · '):'Roll'),scoreCard('Turn',state.turn));board.replaceChildren();
  const indices=[...Array.from({length:12},(_,i)=>23-i),...Array.from({length:12},(_,i)=>i)];
  indices.forEach((point,index)=>{
   const v=state.points[point],top=index<12,row=top?1:2,slot=index%12,col=slot<6?slot+1:slot+2;
   const b=btn('','backgammon-point '+(top?'bg-top':'bg-bottom')+((point%2===0)?' bg-cream':' bg-teal'),()=>{});
   b.disabled=true;b.style.gridRow=String(row);b.style.gridColumn=String(col);
   const label=el('span','bg-point-label',String(point+1)),checkers=el('span','checkers'),n=Math.abs(v);
   for(let i=0;i<Math.min(n,5);i++)checkers.append(el('i','bg-checker '+(v>0?'p1':'p2')));
   if(n>5)checkers.append(el('small','bg-stack-count','+'+(n-5)));
   b.append(checkers,label);
   b.setAttribute('aria-label','Point '+(point+1)+': '+(v>0?'Player 1':v<0?'Player 2':'empty')+', '+n+' checkers');
   board.append(b);
  });
  const bar=el('div','backgammon-bar');
  const barTop=el('div','bg-bar-stack'),barBottom=el('div','bg-bar-stack');
  for(let i=0;i<Math.min(5,state.bar[0]);i++)barTop.append(el('i','bg-checker p1'));
  for(let i=0;i<Math.min(5,state.bar[1]);i++)barBottom.append(el('i','bg-checker p2'));
  if(state.bar[0]>5)barTop.append(el('small','bg-stack-count','+'+(state.bar[0]-5)));
  if(state.bar[1]>5)barBottom.append(el('small','bg-stack-count','+'+(state.bar[1]-5)));
  bar.append(el('span','bg-bar-title','BAR'),barTop,barBottom);
  bar.style.gridColumn='7';bar.style.gridRow='1 / 3';
  board.append(bar);
  note.textContent=state.over?`Player ${state.winner} bore off all fifteen checkers.`:state.dice.length?`Player ${state.turn}: use the dice shown. ${state.bar[state.turn-1]} checkers are on the bar.`:`Player ${state.turn}: roll the dice. ${state.bar[state.turn-1]} checkers are on the bar.`;
  actions.replaceChildren();if(!state.dice.length){const roll=btn('Roll dice','primary',()=>api.dispatch({type:'roll'},actorFor(api,state.turn)));roll.disabled=!canAct();actions.append(roll)}else{const moves=legal();if(!moves.length){const pass=btn('No legal move · End turn','primary',()=>api.dispatch({type:'pass'},actorFor(api,state.turn)));pass.disabled=!canAct();actions.append(pass)}else for(const move of moves){const from=move.from===-1?'Bar':`Point ${move.from+1}`,to=move.to===-1?'Off':`Point ${move.to+1}`,b=btn(`${from} → ${to} · ${move.die}`,'ghost-btn bg-move',()=>api.dispatch({type:'move',from:move.from,to:move.to,die:move.die},actorFor(api,state.turn)));b.disabled=!canAct();b.setAttribute('aria-label',`Move from ${from} to ${to} using die ${move.die}`);actions.append(b)}}
  setStatus(state.over?'Backgammon complete.':state.dice.length?`Player ${state.turn} to move.`:`Player ${state.turn} to roll.`)
 }
 function botChoice(){return waveBots.backgammonChoice(state,state.turn,legal(),WGR)}
 function scheduleBot(){if(!api.isBot||state.turn!==2||state.over)return;botDelay(api,()=>{if(state.over||state.turn!==2)return;if(!state.dice.length){api.botMove({type:'roll'});return}const moves=legal();if(!moves.length){api.botMove({type:'pass'});return}const m=botChoice();if(!m)return;api.botMove({type:'move',from:m.from,to:m.to,die:m.die})},70)}
 function act(a,side){if(state.over||side!==state.turn||![1,2].includes(side)||!a||typeof a!=='object')return false;if(a.type==='roll'){if(state.dice.length)return false;const d1=1+Math.floor(api.random()*6),d2=1+Math.floor(api.random()*6);state.dice=d1===d2?[d1,d1,d1,d1]:[d1,d2];if(!legal().length){state.dice=[];state.turn=3-side;setStatus(`Player ${side} has no legal move. Turn passes.`)}api.sfx.click();render();scheduleBot();return true}if(a.type==='pass'){if(!state.dice.length||legal().length)return false;state.dice=[];state.turn=3-side;render();scheduleBot();return true}if(a.type!=='move'||!Number.isInteger(a.die)||!Number.isInteger(a.from)||!Number.isInteger(a.to))return false;const move=legal().find(m=>m.from===a.from&&m.to===a.to&&m.die===a.die);if(!move)return false;const next=WGR.backgammonApplyMove(state,side,move);if(!next)return false;state.points=next.points;state.bar=next.bar;state.off=next.off;const at=state.dice.indexOf(a.die);if(at<0)return false;state.dice.splice(at,1);state.moves++;api.sfx.move();if(state.off[side-1]===15){state.over=true;state.winner=side;state.dice=[];api.finish(side)}else if(!state.dice.length||!legal().length){state.dice=[];state.turn=3-side}render();scheduleBot();return true}
 function validSnapshot(snap){return WGR.backgammonValidState(snap)}
 api.onAction(act);api.setSnapshot(()=>({points:state.points.slice(),bar:state.bar.slice(),off:state.off.slice(),turn:state.turn,dice:state.dice.slice(),over:state.over,winner:state.winner,moves:state.moves}),snap=>{if(!validSnapshot(snap))return false;state={points:snap.points.slice(),bar:snap.bar.slice(),off:snap.off.slice(),turn:snap.turn,dice:snap.dice.slice(),over:snap.over,winner:snap.winner,moves:snap.moves||0};render();return true});render();scheduleBot();return()=>{}}});

register({id:'passing-moves',title:'Passing Moves',cat:'board',mode:'versus',icon:'🀄',genre:'Tactical movement-card duel',featured:true,desc:'Move five pieces with shifting movement cards. Capture students to open lanes, then take the rival Master or reach the opposite temple.',rules:'An original 5×5 movement-card duel. Each player has four students and one Master. Two movement cards are in each hand and one is in the centre. Choose a card, select one of your pieces and move it by one of that card’s arrows. You may capture and remove an opposing student or Master. Player 2 mirrors the arrows vertically. After the move, exchange the used card with the centre card. Capture the opposing Master or move your own Master onto the rival temple at the centre of their home row to win. Movement cards and names are original to DUO.',mount(root,api){
 const board=Array(25).fill(0);for(let c=0;c<5;c++){board[20+c]=c===2?2:1;board[c]=c===2?-2:-1}const deck=Array.from({length:16},(_,i)=>i);for(let i=deck.length-1;i>0;i--){const j=Math.floor(api.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}let state={board,hands:[deck.slice(0,2),deck.slice(2,4)],center:deck[4],unused:deck.slice(5),turn:api.firstPlayer,over:false,winner:null,moves:0};let chosenCard=-1,chosenFrom=-1;const stats=el('div','scoreline'),handTitle=el('div','mini-label'),hand=el('div','passing-hand'),center=el('div','game-note'),grid=el('div','board');grid.style.gridTemplateColumns='repeat(5,minmax(0,1fr))';const note=el('div','game-note');root.append(stats,handTitle,hand,center,note,grid);
 const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn),moves=()=>chosenCard>=0&&chosenFrom>=0?WGR.passingMoves(state.board,state.turn,state.hands[state.turn-1],chosenCard,chosenFrom):[];
 function render(){stats.replaceChildren();stats.append(scoreCard('Turn',state.turn),scoreCard('P1 pieces',state.board.filter(v=>v>0).length),scoreCard('P2 pieces',state.board.filter(v=>v<0).length),scoreCard('Moves',state.moves));const view=api.isLocal?state.turn:api.isOnline?api.role:1;handTitle.textContent=`Player ${view} movement cards${api.isLocal?' · Current hand':' · Your hand'}`;hand.replaceChildren();state.hands[view-1].forEach((id,index)=>{const card=WGR.PASSING_CARDS[id],arrows=card.moves.map(([dr,dc])=>{const rr=view===1?dr:-dr,dir=rr<0?(dc<0?'↖':dc>0?'↗':'↑'):rr>0?(dc<0?'↙':dc>0?'↘':'↓'):(dc<0?'←':'→');return dir+((Math.abs(rr)>1||Math.abs(dc)>1)?Math.max(Math.abs(rr),Math.abs(dc)):'')}).join(' '),b=btn(`${card.name} · ${arrows}`,'passing-card'+(chosenCard===index?' active':''),()=>{chosenCard=index;chosenFrom=-1;render()});b.disabled=!canAct()||state.turn!==view;b.setAttribute('aria-label',`${card.name} movement card. Moves: ${arrows}`);hand.append(b)});center.textContent=`Centre card: ${WGR.PASSING_CARDS[state.center].name}. The used card replaces it.`;note.textContent=state.over?`Player ${state.winner} wins the temple duel.`:chosenCard<0?'Choose one of your two movement cards.':chosenFrom<0?'Choose one of your pieces.':`Choose a highlighted destination for your ${WGR.PASSING_CARDS[state.hands[state.turn-1][chosenCard]].name} card.`;grid.replaceChildren();const legal=new Set(moves().map(m=>m.to));for(let i=0;i<25;i++){const value=state.board[i],master=Math.abs(value)===2,b=btn(value===0?'':master?'◆':'●','passing-cell'+(value>0?' p1':value<0?' p2':'')+(master?' master':'')+(legal.has(i)?' legal':''),()=>{if(!canAct())return;if(legal.has(i)){api.dispatch({type:'move',card:chosenCard,from:chosenFrom,to:i},actorFor(api,state.turn));return}if(value&&(Math.sign(value)===(state.turn===1?1:-1))){chosenFrom=i;render()}else{chosenFrom=-1;render()}});b.disabled=!canAct()||(!legal.has(i)&&Math.sign(value)!==(state.turn===1?1:-1)&&value!==0);b.setAttribute('aria-label',`Row ${Math.floor(i/5)+1}, column ${i%5+1}${value===0?', empty':master?`, Player ${value>0?1:2} Master`:`, Player ${value>0?1:2} student`}${legal.has(i)?', legal destination':''}`);grid.append(b)}setStatus(state.over?'Passing Moves complete.':`Player ${state.turn} to play.`)}
 function botChoice(){return waveBots.passingChoice(state,WGR)}
 function act(a,side){if(state.over||side!==state.turn||![1,2].includes(side)||!a||a.type!=='move'||!Number.isInteger(a.card)||!Number.isInteger(a.from)||!Number.isInteger(a.to))return false;const move=WGR.passingMoves(state.board,side,state.hands[side-1],a.card,a.from).find(m=>m.to===a.to);if(!move)return false;const piece=state.board[move.from],target=state.board[move.to],used=state.hands[side-1][move.card];state.board[move.from]=0;state.board[move.to]=piece;state.hands[side-1][move.card]=state.center;state.center=used;state.moves++;chosenCard=chosenFrom=-1;api.sfx.move();if(Math.abs(target)===2||piece===2&&move.to===2||piece===-2&&move.to===22){state.over=true;state.winner=side;api.finish(side)}else state.turn=3-side;render();scheduleBot();return true}
 function scheduleBot(){if(api.isBot&&state.turn===2&&!state.over)botDelay(api,()=>{const m=botChoice();if(m)api.botMove({type:'move',card:m.card,from:m.from,to:m.to})})}
 function validSnapshot(snap){return WGR.passingValidState(snap)}
 api.onAction(act);api.setSnapshot(()=>({board:state.board.slice(),hands:state.hands.map(h=>h.slice()),center:state.center,unused:state.unused.slice(),turn:state.turn,over:state.over,winner:state.winner,moves:state.moves}),snap=>{if(!validSnapshot(snap))return false;state={board:snap.board.slice(),hands:snap.hands.map(h=>h.slice()),center:snap.center,unused:snap.unused.slice(),turn:snap.turn,over:snap.over,winner:snap.winner,moves:snap.moves};chosenCard=chosenFrom=-1;render();return true});render();scheduleBot();return()=>{}}});

register({id:'shape-lock',title:'Shape Lock',cat:'board',mode:'versus',icon:'🧩',genre:'Abstract polyomino placement',featured:true,desc:'Place original three-cell shapes, complete 2×2 locks and reach three points before the board closes.',rules:'An original 6×6 placement duel. Players alternate placing a three-cell L triomino or straight triomino on empty cells. Rotate the shape before choosing its top-left anchor; pieces may not overlap or leave the board. Every time your move completes a monochrome 2×2 square, you score one Lock point. Each square scores once. First to three Lock points wins. If neither shape can be placed, the player with more Lock points wins; a tie is a draw.',mount(root,api){
 let state={board:Array(36).fill(0),turn:api.firstPlayer,firstPlayer:api.firstPlayer,over:false,winner:null,placements:0};let shape='L',orientation=0;const stats=el('div','scoreline'),note=el('div','game-note'),controls=el('div','shape-controls'),grid=el('div','board');grid.style.gridTemplateColumns='repeat(6,minmax(0,1fr))';root.append(stats,note,controls,grid);
 const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn),scores=()=>WGR.shapeLockScore(state.board),cells=(sh=shape,o=orientation,r=0,c=0)=>WGR.shapeLockCells(sh,o,r,c),canPlace=(sh,o,r,c)=>{const ids=cells(sh,o,r,c);return ids.length===3&&ids.every(i=>state.board[i]===0)};
 function hasAny(){for(const sh of ['L','I'])for(let o=0;o<4;o++)for(let r=0;r<6;r++)for(let c=0;c<6;c++)if(canPlace(sh,o,r,c))return true;return false}
 function render(){const sc=scores();stats.replaceChildren();stats.append(scoreCard('Player 1 Locks',sc[0]),scoreCard('Player 2 Locks',sc[1]),scoreCard('Turn',state.turn),scoreCard('Placements',state.placements));note.textContent=state.over?`Final Locks: ${sc[0]} to ${sc[1]}.`: `Player ${state.turn}: choose a shape and rotation, then tap its top-left anchor. Each completed 2×2 square scores one Lock.`;controls.replaceChildren();for(const sh of ['L','I']){const b=btn(sh==='L'?'L shape · corner':'I shape · straight','ghost-btn'+(shape===sh?' active':''),()=>{shape=sh;render()});b.disabled=!canAct();controls.append(b)}for(let o=0;o<(shape==='L'?4:2);o++){const b=btn(`Rotate ${o+1}`,'ghost-btn'+(orientation===o?' active':''),()=>{orientation=o;render()});b.disabled=!canAct();controls.append(b)}grid.replaceChildren();const preview=new Set();if(!api.isBot||state.turn===1){for(let r=0;r<6;r++)for(let c=0;c<6;c++)for(const id of cells(shape,orientation,r,c))preview.add(id)}for(let i=0;i<36;i++){const value=state.board[i],r=Math.floor(i/6),c=i%6,ids=cells(shape,orientation,r,c),legal=ids.length===3&&ids.every(x=>state.board[x]===0),b=btn(value?value===1?'●':'●':'','board-cell small'+(value===1?' p1':value===2?' p2':legal?' empty':''),()=>{if(legal)api.dispatch({shape,orientation,row:r,col:c},actorFor(api,state.turn))});b.disabled=!canAct()||!legal;b.setAttribute('aria-label',`Row ${r+1}, column ${c+1}${value?`, Player ${value} cell`:legal?', legal shape anchor':', unavailable anchor'}`);grid.append(b)}setStatus(state.over?'Shape Lock complete.':`Player ${state.turn} to place a shape.`)}
 function placements(){const out=[];for(const sh of ['L','I'])for(let o=0;o<(sh==='L'?4:2);o++)for(let r=0;r<6;r++)for(let c=0;c<6;c++){const ids=cells(sh,o,r,c);if(ids.length===3&&ids.every(i=>state.board[i]===0))out.push({shape:sh,orientation:o,row:r,col:c,cells:ids})}return out}
 function botChoice(){return waveBots.shapeLockChoice(state,WGR)}
 function act(a,side){if(state.over||side!==state.turn||![1,2].includes(side)||!a||!['L','I'].includes(a.shape)||!Number.isInteger(a.orientation)||!Number.isInteger(a.row)||!Number.isInteger(a.col))return false;const ids=cells(a.shape,a.orientation,a.row,a.col);if(ids.length!==3||!ids.every(i=>state.board[i]===0))return false;ids.forEach(i=>state.board[i]=side);state.placements++;api.sfx.click();state.turn=3-side;const sc=scores();if(sc[side-1]>=3){state.over=true;state.winner=side;api.finish(side)}else if(!hasAny()){state.over=true;state.winner=sc[0]===sc[1]?0:sc[0]>sc[1]?1:2;api.finish(state.winner)}render();scheduleBot();return true}
 function scheduleBot(){if(api.isBot&&state.turn===2&&!state.over)botDelay(api,()=>{const m=botChoice();if(m)api.botMove({shape:m.shape,orientation:m.orientation,row:m.row,col:m.col})})}
 function validSnapshot(snap){return WGR.shapeLockValidState(snap)}
 api.onAction(act);api.setSnapshot(()=>({board:state.board.slice(),turn:state.turn,firstPlayer:state.firstPlayer,over:state.over,winner:state.winner,placements:state.placements}),snap=>{if(!validSnapshot(snap))return false;state={board:snap.board.slice(),turn:snap.turn,firstPlayer:snap.firstPlayer,over:snap.over,winner:snap.winner,placements:snap.placements};render();return true});render();scheduleBot();return()=>{}}});

register({id:'pyramid',title:'Pyramid',cat:'board',mode:'versus',icon:'🔺',genre:'Stacking and recovery strategy',featured:true,desc:'Build a four-level pyramid, use same-colour squares to recall free balls and claim the apex.',rules:'A two-player stacking strategy game with a 4×4 base, then 3×3, 2×2 and one apex. Place one of your balls on an empty base space or a higher space only when all four balls directly beneath it are present. If you have a complete 2×2 square of your colour on any level, you may recall up to two of your own balls that are not supporting another ball, returning them to your reserve. You may recall before placing, or after a placement that completes a square. Finish your turn after placing and taking any optional recalls. The player who places the ball on the apex wins. Each player starts with fifteen balls.',mount(root,api){
 let state={layers:[Array(16).fill(0),Array(9).fill(0),Array(4).fill(0),[0]],reserve:[15,15],turn:api.firstPlayer,over:false,winner:null,recallsUsed:0,recallAvailable:false,placedThisTurn:false,passes:0};let mode='place';const stats=el('div','scoreline'),note=el('div','game-note'),controls=el('div','shape-controls'),levels=el('div','pyramid-stack');root.append(stats,note,controls,levels);
 const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn);
 function removable(){const out=[];for(let l=0;l<4;l++){const n=WGR.PYRAMID_SIZES[l];for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(state.layers[l][r*n+c]===state.turn&&WGR.pyramidCanRemove(state.layers,l,r,c))out.push({layer:l,row:r,col:c})}return out}
 function available(){const out=[];for(let l=0;l<4;l++){const n=WGR.PYRAMID_SIZES[l];for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(state.reserve[state.turn-1]>0&&WGR.pyramidCanPlace(state.layers,l,r,c))out.push({layer:l,row:r,col:c})}return out}
 function canRecall(){return state.recallAvailable&&state.recallsUsed<2&&removable().length>0}
 function canPass(){return !state.placedThisTurn&&available().length===0&&!canRecall()}
 function finishTurn(){state.turn=3-state.turn;state.recallsUsed=0;state.placedThisTurn=false;state.recallAvailable=WGR.pyramidHasSquare(state.layers,state.turn);mode='place'}
 function render(){stats.replaceChildren();stats.append(scoreCard('P1 reserve',state.reserve[0]),scoreCard('P2 reserve',state.reserve[1]),scoreCard('Turn',state.turn),scoreCard('Recalls',`${state.recallsUsed}/2`));note.textContent=state.over?`Player ${state.winner} claimed the apex.`:state.placedThisTurn?`Player ${state.turn}: your ball is placed. Recall up to ${2-state.recallsUsed} unsupported ball(s), or finish your turn.`:state.recallAvailable?`Player ${state.turn}: use a same-colour square to recall up to two unsupported balls, then place.`:`Player ${state.turn}: place a ball on the base or on four occupied supports.`;controls.replaceChildren();const place=btn('Place ball','ghost-btn'+(mode==='place'?' active':''),()=>{mode='place';render()});place.disabled=!canAct()||state.placedThisTurn;controls.append(place);const rec=btn('Recall ball','ghost-btn'+(mode==='recall'?' active':''),()=>{mode='recall';render()});rec.disabled=!canAct()||!state.recallAvailable||state.recallsUsed>=2||!removable().length;controls.append(rec);if(!state.placedThisTurn&&canPass()){const pass=btn('No move available · Pass turn','ghost-btn',()=>api.dispatch({type:'pass'},actorFor(api,state.turn)));pass.disabled=!canAct();controls.append(pass)}if(state.placedThisTurn){const end=btn('Finish turn','primary',()=>api.dispatch({type:'end'},actorFor(api,state.turn)));end.disabled=!canAct();controls.append(end)}levels.replaceChildren();for(let l=0;l<4;l++){const section=el('section','pyramid-level'),heading=el('h4','',`Level ${l+1} · ${WGR.PYRAMID_SIZES[l]}×${WGR.PYRAMID_SIZES[l]}`),grid=el('div','pyramid-grid');grid.style.gridTemplateColumns=`repeat(${WGR.PYRAMID_SIZES[l]},minmax(0,1fr))`;const n=WGR.PYRAMID_SIZES[l];for(let i=0;i<n*n;i++){const r=Math.floor(i/n),c=i%n,value=state.layers[l][i],placeable=WGR.pyramidCanPlace(state.layers,l,r,c)&&state.reserve[state.turn-1]>0,recallable=value===state.turn&&WGR.pyramidCanRemove(state.layers,l,r,c),can=mode==='recall'?state.recallAvailable&&state.recallsUsed<2&&recallable:!state.placedThisTurn&&placeable;const b=btn(value===1?'●':value===2?'●':'','pyramid-cell'+(value===1?' p1':value===2?' p2':can?' legal':''),()=>{if(!canAct())return;if(mode==='recall'&&recallable)api.dispatch({type:'recall',layer:l,row:r,col:c},actorFor(api,state.turn));else if(mode==='place'&&placeable)api.dispatch({type:'place',layer:l,row:r,col:c},actorFor(api,state.turn))});b.disabled=!canAct()||!can;b.setAttribute('aria-label',`Level ${l+1}, row ${r+1}, column ${c+1}${value?`, Player ${value} ball`:can?', available action':', unavailable'}`);grid.append(b)}section.append(heading,grid);levels.append(section)}setStatus(state.over?'Pyramid complete.':`Player ${state.turn} to play.`)}
 function botChoice(){return waveBots.pyramidChoice(state,WGR)}
 function botRecall(){return waveBots.pyramidRecall(state.layers,2,WGR)}
 function scheduleBot(){if(!api.isBot||state.turn!==2||state.over)return;botDelay(api,()=>{if(state.over||state.turn!==2)return;if(state.placedThisTurn){if(canRecall()){const r=botRecall();if(r){api.botMove({type:'recall',...r});return}}api.botMove({type:'end'});return}if(canPass()){api.botMove({type:'pass'});return}if(state.recallAvailable&&state.recallsUsed<2&&state.reserve[1]<=2){const r=botRecall();if(r){api.botMove({type:'recall',...r});return}}const p=botChoice();if(p)api.botMove({type:'place',...p})},80)}
 function act(a,side){if(state.over||side!==state.turn||![1,2].includes(side)||!a||typeof a!=='object')return false;if(a.type==='pass'){if(!canPass())return false;state.passes++;if(state.passes>=2){state.over=true;state.winner=0;api.finish(0)}else finishTurn();render();scheduleBot();return true}if(a.type==='recall'){if(!state.recallAvailable||state.recallsUsed>=2||!Number.isInteger(a.layer)||!Number.isInteger(a.row)||!Number.isInteger(a.col)||!WGR.pyramidCanRemove(state.layers,a.layer,a.row,a.col)||state.layers[a.layer][a.row*WGR.PYRAMID_SIZES[a.layer]+a.col]!==side)return false;const n=WGR.PYRAMID_SIZES[a.layer];state.layers[a.layer][a.row*n+a.col]=0;state.reserve[side-1]++;state.recallsUsed++;state.passes=0;api.sfx.click();render();scheduleBot();return true}if(a.type==='end'){if(!state.placedThisTurn||!state.recallAvailable)return false;finishTurn();render();scheduleBot();return true}if(a.type==='place'){if(state.placedThisTurn||state.reserve[side-1]<=0||!Number.isInteger(a.layer)||!Number.isInteger(a.row)||!Number.isInteger(a.col)||!WGR.pyramidCanPlace(state.layers,a.layer,a.row,a.col))return false;const n=WGR.PYRAMID_SIZES[a.layer];state.layers[a.layer][a.row*n+a.col]=side;state.reserve[side-1]--;state.placedThisTurn=true;state.passes=0;api.sfx.move();if(a.layer===3){state.over=true;state.winner=side;api.finish(side)}else if(WGR.pyramidHasSquare(state.layers,side)&&state.recallsUsed<2){state.recallAvailable=true;mode='recall'}else finishTurn();render();scheduleBot();return true}return false}
 function validSnapshot(snap){return WGR.pyramidValidState(snap)}
 api.onAction(act);api.setSnapshot(()=>({layers:state.layers.map(a=>a.slice()),reserve:state.reserve.slice(),turn:state.turn,over:state.over,winner:state.winner,recallsUsed:state.recallsUsed,recallAvailable:state.recallAvailable,placedThisTurn:state.placedThisTurn,passes:state.passes}),snap=>{if(!validSnapshot(snap))return false;state={layers:snap.layers.map(a=>a.slice()),reserve:snap.reserve.slice(),turn:snap.turn,over:snap.over,winner:snap.winner,recallsUsed:snap.recallsUsed,recallAvailable:snap.recallAvailable,placedThisTurn:snap.placedThisTurn,passes:snap.passes};mode='place';render();return true});render();scheduleBot();return()=>{}}});


register({
 id:'sumo-ring',title:'Dohyo Duel',cat:'arcade',mode:'versus',icon:'🥋',
 genre:'Ring-out sumo tactics',featured:true,
 desc:'A tiny ring, two wrestlers and one goal: use clever shoves to push your rival out.',
 rules:'A quick two-player sumo duel on a 5×5 ring. On your turn, move your wrestler one orthogonal square into an empty space, or step into an adjacent opponent to push them one square farther in the same direction. A push is legal only when the square beyond the opponent is empty, unless that push sends them out of the ring. Push the rival over the edge to win. You cannot move diagonally or push through another wrestler.',
 mount(root,api){
  let state=WGR.sumoInitial(api.firstPlayer),selected=-1;
  const stats=el('div','scoreline'),note=el('div','game-note'),grid=el('div','sumo-board');
  grid.style.gridTemplateColumns='repeat(5,minmax(0,1fr))';
  root.append(stats,note,grid);
  const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn);
  function render(){
   const moves=WGR.sumoMoves(state,state.turn),legal=new Map();
   if(selected>=0)for(const move of moves)if(move.from===selected)legal.set(move.to,move);
   stats.replaceChildren();
   stats.append(scoreCard('Player 1',state.board.includes(1)?'In the ring':'Out'),scoreCard('Player 2',state.board.includes(2)?'In the ring':'Out'),scoreCard('Moves',state.moves));
   note.textContent=state.over?'The wrestler pushed out of the dohyo loses.':'Player '+state.turn+': select your wrestler, then tap a highlighted square'+(selected>=0?' · Tap the rival to shove them':' or an adjacent rival to push')+'.';
   grid.replaceChildren();
   for(let i=0;i<25;i++){
    const value=state.board[i],edge=Math.floor(i/5)===0||Math.floor(i/5)===4||i%5===0||i%5===4;
    const b=btn(value?'●':'','sumo-cell'+(value===1?' p1':value===2?' p2':'')+(edge?' edge':'')+(selected===i?' selected':'')+(legal.has(i)?' legal':''),
     ()=>{if(!canAct())return;if(legal.has(i)){api.dispatch(legal.get(i),actorFor(api,state.turn));return}if(value===state.turn){selected=i;render()}else{selected=-1;render()}});
    b.disabled=!canAct()||(!legal.has(i)&&value!==state.turn);
    b.setAttribute('aria-label','Ring row '+(Math.floor(i/5)+1)+', column '+(i%5+1)+(value?', Player '+value+' wrestler':edge?', outer ring':', empty')+(legal.has(i)?', legal move or push':''));
    grid.append(b);
   }
   setStatus(state.over?'Player '+state.winner+' wins the sumo duel.':'Player '+state.turn+' to move.');
  }
  function scheduleBot(){
   if(!api.isBot||state.turn!==2||state.over)return;
   botDelay(api,()=>{const move=WGR.sumoBotChoice(state,2);if(move)api.botMove(move)},90);
  }
  function act(action,side){
   const next=WGR.sumoApply(state,side,action);if(!next)return false;
   state=next;selected=-1;api.sfx.move();
   if(state.over){setStatus('Player '+side+' wins by ring-out.');api.sfx.hit();api.finish(side)}
   render();scheduleBot();return true;
  }
  api.onAction(act);
  api.setSnapshot(()=>({...state,board:state.board.slice()}),snap=>{
   if(!WGR.sumoValidState(snap))return false;
   state={...snap,board:snap.board.slice()};selected=-1;render();scheduleBot();return true;
  });
  render();scheduleBot();return()=>{selected=-1};
 }
});

register({
 id:'block-crew',title:'Block Crew',cat:'coop',mode:'coop',icon:'🧱',
 genre:'Co-operative block puzzle',featured:true,botPartnerModes:['coop'],
 desc:'Take turns placing chunky shapes, clear full rows and columns, and keep the shared board alive.',
 rules:'A shared 8×8 block puzzle for two teammates. Players alternate turns, choosing one of the three shared shapes and placing it on empty squares. Rotate a shape before placing it. Complete any full row or column to clear it and earn points; simultaneous row and column clears all count. The shared tray refreshes after all three shapes have been used. Work together to keep making legal placements and build the highest team score before the board jams. The bot partner uses the same public board and tray.',
 mount(root,api){
  const shapeNames=['Dot','Domino','Tri-bar','Long bar','Square','Corner','L-piece','T-piece','S-piece','Z-piece','Big corner','U-piece'];
  const deck=Array.from({length:6},()=>Array.from({length:WGR.BLOCK_CREW_SHAPES.length},(_,i)=>i)).flat();
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(api.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
  let state={board:Array(64).fill(0),deck,deckIndex:0,tray:deck.slice(0,3),used:[false,false,false],turn:api.firstPlayer,score:0,lines:0,placements:0,lastClearCount:0,over:false,winner:null};
  let selectedSlot=0,rotation=0;
  const stats=el('div','scoreline'),note=el('div','game-note'),tray=el('div','block-crew-tray'),controls=el('div','control-row'),grid=el('div','block-crew-board');
  grid.style.gridTemplateColumns='repeat(8,minmax(0,1fr))';
  root.append(stats,note,tray,controls,grid);
  const canAct=()=>!state.over&&!(api.isBot&&state.turn===2)&&!(api.isOnline&&api.role!==state.turn);
  function previewFor(shape,rot){
   const coords=WGR.blockCrewShapeCoords(shape,rot),rows=Math.max(...coords.map(p=>p[0]))+1,cols=Math.max(...coords.map(p=>p[1]))+1;
   const box=el('span','block-crew-preview');box.style.gridTemplateColumns='repeat('+cols+',8px)';
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)box.append(el('i',coords.some(p=>p[0]===r&&p[1]===c)?'filled':''));
   return box;
  }
  function render(){
   stats.replaceChildren();
   stats.append(scoreCard('Team score',state.score),scoreCard('Lines cleared',state.lines),scoreCard('Turns',state.placements),scoreCard('Next player',state.turn));
   note.textContent=state.over?'Shared run finished · '+state.score+' points · '+state.lines+' lines cleared.':'Player '+state.turn+': choose a remaining shape, rotate it if needed, then place it on the shared board.';
   tray.replaceChildren();
   state.tray.forEach((shape,slot)=>{
    const b=btn('', 'block-crew-piece'+(selectedSlot===slot?' selected':'')+(state.used[slot]?' used':''),()=>{if(!canAct()||state.used[slot])return;selectedSlot=slot;rotation=0;render()});
    b.disabled=!canAct()||state.used[slot];
    b.append(el('span','block-crew-piece-name',shapeNames[shape]),previewFor(shape,selectedSlot===slot?rotation:0),el('small','',state.used[slot]?'Used':'Available'));
    tray.append(b);
   });
   controls.replaceChildren();
   const rotate=btn('↻ Rotate shape','ghost-btn',()=>{rotation=(rotation+1)%4;render()});
   rotate.disabled=!canAct()||state.used[selectedSlot];controls.append(rotate);
   const clear=btn('Clear selection','ghost-btn',()=>{selectedSlot=state.used.findIndex(v=>!v);if(selectedSlot<0)selectedSlot=0;rotation=0;render()});
   clear.disabled=!canAct();controls.append(clear);
   grid.replaceChildren();
   const shape=state.tray[selectedSlot];
   for(let i=0;i<64;i++){
    const value=state.board[i],row=Math.floor(i/8),col=i%8;
    const cells=WGR.blockCrewCells(shape,rotation,row,col);
    const valid=!state.used[selectedSlot]&&cells.length>0&&cells.every(id=>state.board[id]===0);
    const b=btn(value?'■':'','block-crew-cell'+(value===1?' p1':value===2?' p2':'')+(valid?' anchor':''),
     ()=>{if(!canAct()||!valid)return;api.dispatch({type:'place',slot:selectedSlot,rotation,row,col},actorFor(api,state.turn))});
    b.disabled=!canAct()||!!value||!valid;
    b.setAttribute('aria-label','Row '+(row+1)+', column '+(col+1)+(value?', occupied':valid?', legal placement anchor':', empty'));
    grid.append(b);
   }
   setStatus(state.over?'Block Crew run complete.':'Player '+state.turn+' to place a shape · '+state.score+' shared points.');
  }
  function scheduleBot(){
   if(!api.isBot||state.turn!==2||state.over)return;
   botDelay(api,()=>{const move=WGR.blockCrewBotChoice(state,2);if(move)api.botMove(move)},100);
  }
  function act(action,side){
   const next=WGR.blockCrewApply(state,side,action);if(!next)return false;
   state=next;selectedSlot=state.used.findIndex(v=>!v);if(selectedSlot<0)selectedSlot=0;rotation=0;
   if(state.lastClearCount){api.sfx.score()}else api.sfx.move();
   if(state.over){setStatus('Shared puzzle complete · '+state.score+' points.');api.finish(0)}
   render();scheduleBot();return true;
  }
  api.onAction(act);
  api.setSnapshot(()=>({...state,board:state.board.slice(),deck:state.deck.slice(),tray:state.tray.slice(),used:state.used.slice()}),snap=>{
   if(!WGR.blockCrewValidState(snap))return false;
   state={...snap,board:snap.board.slice(),deck:snap.deck.slice(),tray:snap.tray.slice(),used:snap.used.slice()};
   selectedSlot=state.used.findIndex(v=>!v);if(selectedSlot<0)selectedSlot=0;rotation=0;render();scheduleBot();return true;
  });
  render();scheduleBot();return()=>{};
 }
});


window.DUO_WAVE_A_GAMES=waveGames;
window.DUO_WAVE_A_BOTS=waveBots;
})();
