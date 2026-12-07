/* DUO classic-game rules. Pure functions shared by the browser games and offline tests. */
(function (root) {
  'use strict';

  const RANK_LABELS = Object.freeze({1:'A',2:'2',3:'3',4:'4',5:'5',6:'6',7:'7',8:'J',9:'N',10:'K'});
  const SUIT_LABELS = Object.freeze(['Coins','Cups','Swords','Clubs']);
  const SUIT_GLYPHS = Object.freeze(['🪙','🏆','⚔️','♣']);
  const BRISCOLA_STRENGTH = Object.freeze({1:10,3:9,10:8,9:7,8:6,7:5,6:4,5:3,4:2,2:1});
  const SCOPA_PRIMIERA = Object.freeze({1:16,2:12,3:13,4:14,5:15,6:18,7:21,8:10,9:10,10:10});

  function makeItalianDeck() {
    const deck=[];
    for(let suit=0;suit<4;suit++) for(let rank=1;rank<=10;rank++) deck.push({id:`${suit}-${rank}`,suit,rank});
    return deck;
  }
  function validCard(card) {
    return !!card && typeof card==='object' && Number.isInteger(card.suit) && card.suit>=0 && card.suit<4 && Number.isInteger(card.rank) && card.rank>=1 && card.rank<=10 && card.id===`${card.suit}-${card.rank}`;
  }
  function cardLabel(card) {
    return `${RANK_LABELS[card.rank]} ${SUIT_GLYPHS[card.suit]}`;
  }
  function briscolaPoints(card) {
    return ({1:11,3:10,10:4,9:3,8:2})[card.rank]||0;
  }
  function briscolaStrength(card) { return BRISCOLA_STRENGTH[card.rank]||0; }
  function briscolaFirstWins(first, second, trumpSuit) {
    if(!validCard(first)||!validCard(second)||![0,1,2,3].includes(trumpSuit)) return false;
    if(first.suit===second.suit) return briscolaStrength(first)>briscolaStrength(second);
    if(first.suit===trumpSuit) return true;
    if(second.suit===trumpSuit) return false;
    return true;
  }
  function briscolaTrickPoints(first, second) { return briscolaPoints(first)+briscolaPoints(second); }

  function scopaCardValue(card) { return card && Number.isInteger(card.rank) ? card.rank : 0; }
  function scopaCaptureOptions(playedCard, table) {
    if(!validCard(playedCard)||!Array.isArray(table)) return [];
    const exact=table.filter(c=>validCard(c)&&c.rank===playedCard.rank);
    if(exact.length) return exact.map(c=>[c.id]);
    const out=[];
    const ordered=table.filter(validCard).slice().sort((a,b)=>a.rank-b.rank||a.suit-b.suit);
    function walk(start,sum,picked) {
      if(out.length>=256)return;
      if(sum===playedCard.rank && picked.length){out.push(picked.map(c=>c.id));return}
      if(sum>playedCard.rank)return;
      for(let i=start;i<ordered.length;i++) walk(i+1,sum+ordered[i].rank,[...picked,ordered[i]]);
    }
    walk(0,0,[]);
    return out;
  }
  function scopaHasCapture(playedCard, table) {
    if(!validCard(playedCard)||!Array.isArray(table))return false;
    if(table.some(card=>validCard(card)&&card.rank===playedCard.rank))return true;
    const target=playedCard.rank,possible=Array(target+1).fill(false);possible[0]=true;
    for(const card of table){
      if(!validCard(card)||card.rank>target)continue;
      for(let sum=target;sum>=card.rank;sum--)if(possible[sum-card.rank])possible[sum]=true;
      if(possible[target])return true;
    }
    return possible[target];
  }
  function scopaCaptureValid(playedCard, table, captureIds) {
    if(!validCard(playedCard)||!Array.isArray(table)||!Array.isArray(captureIds)||captureIds.length>table.length) return false;
    if(captureIds.length===0) return !scopaHasCapture(playedCard,table);
    if(new Set(captureIds).size!==captureIds.length) return false;
    const chosen=table.filter(c=>captureIds.includes(c.id));
    if(chosen.length!==captureIds.length||!chosen.every(validCard)) return false;
    const exact=table.filter(c=>validCard(c)&&c.rank===playedCard.rank);
    if(exact.length)return chosen.length===1&&chosen[0].rank===playedCard.rank;
    return chosen.reduce((sum,card)=>sum+card.rank,0)===playedCard.rank;
  }
  function scopaPrimieraValue(card) { return validCard(card)?SCOPA_PRIMIERA[card.rank]:0; }
  function scopaScore(captured, scopaCount=0) {
    const cards=Array.isArray(captured)?captured.filter(validCard):[];
    const coins=cards.filter(c=>c.suit===0);
    const best=[-1,-1,-1,-1];
    for(const c of cards) best[c.suit]=Math.max(best[c.suit],scopaPrimieraValue(c));
    return {
      cards:cards.length,
      coins:coins.length,
      settebello:cards.some(c=>c.suit===0&&c.rank===7)?1:0,
      primiera:best.every(x=>x>=0)?best.reduce((a,b)=>a+b,0):0,
      scope:Math.max(0,Math.floor(Number(scopaCount)||0))
    };
  }
  function scopaAwardPoints(a,b) {
    const points=[0,0];
    if(a.cards!==b.cards)points[a.cards>b.cards?0:1]++;
    if(a.coins!==b.coins)points[a.coins>b.coins?0:1]++;
    points[a.settebello?0:1]+=a.settebello?1:0;
    points[b.settebello?1:0]+=b.settebello?1:0;
    if(a.primiera!==b.primiera)points[a.primiera>b.primiera?0:1]++;
    points[0]+=a.scope;points[1]+=b.scope;
    return points;
  }
  function scopaPrimieraVector(cards) {
    const best=[0,0,0,0];
    for(const card of cards||[])if(validCard(card))best[card.suit]=Math.max(best[card.suit],scopaPrimieraValue(card));
    return best;
  }
  function scopaBotChoice(hand,table,captured,scopeCount,opponentCaptured=[],sweepEligible=true) {
    if(!Array.isArray(hand)||!hand.length||!Array.isArray(table)||!Array.isArray(captured)||!Array.isArray(opponentCaptured))return null;
    const ownBefore=scopaPrimieraVector(captured),oppBefore=scopaPrimieraVector(opponentCaptured),choices=[];
    hand.forEach((card,index)=>{
      if(!validCard(card))return;
      const options=scopaCaptureOptions(card,table);
      if(options.length){
        for(const ids of options){
          const picked=table.filter(item=>ids.includes(item.id));if(picked.length!==ids.length)continue;
          const sweep=sweepEligible&&table.length>0&&picked.length===table.length;
          const next=[...captured,card,...picked],after=scopaScore(next,scopeCount+(sweep?1:0)),afterPrime=scopaPrimieraVector(next);
          const coins=after.coins-scopaScore(captured,scopeCount).coins;
          const settebello=after.settebello-scopaScore(captured,scopeCount).settebello;
          const primeGain=afterPrime.reduce((sum,value,suit)=>sum+Math.max(0,value-ownBefore[suit]),0);
          const denial=picked.reduce((sum,item)=>sum+Math.max(0,scopaPrimieraValue(item)-oppBefore[item.suit])*.035,0);
          const score=picked.length*.65+coins*3.1+settebello*28+primeGain*.12+(sweep?13:0)+denial;
          choices.push({index,ids:ids.slice(),score});
        }
      }else{
        // A card left on the table is a future capture opportunity for the rival.
        const exposure=(card.suit===0?2.2:0)+(card.suit===0&&card.rank===7?24:0)+scopaPrimieraValue(card)*.035+card.rank*.055;
        choices.push({index,ids:[],score:-exposure});
      }
    });
    choices.sort((a,b)=>b.score-a.score||a.index-b.index||a.ids.join(',').localeCompare(b.ids.join(',')));
    if(!choices.length)return null;
    return {index:choices[0].index,ids:choices[0].ids};
  }
  function briscolaBotChoice(hand,trick,trumpSuit) {
    if(!Array.isArray(hand)||!hand.length||!Array.isArray(trick)||![0,1,2,3].includes(trumpSuit))return null;
    let bestIndex=-1,bestScore=-Infinity;
    for(let index=0;index<hand.length;index++){
      const card=hand[index];if(!validCard(card))continue;
      const points=briscolaPoints(card),strength=briscolaStrength(card),isTrump=card.suit===trumpSuit;
      let score;
      if(!trick.length){
        score=-strength*.55-points*.72-(isTrump?3.8:0);
      }else{
        const lead=trick[0]?.card;if(!validCard(lead))continue;
        const wins=!briscolaFirstWins(lead,card,trumpSuit),value=briscolaTrickPoints(lead,card);
        // The winner takes both cards: trick value matters more than saving a
        // moderately strong card, but low-value tricks should not burn a trump.
        score=(wins?value*1.8+3:-value*1.8)-strength*.42-points*.18-(isTrump?4.1:0);
      }
      if(score>bestScore+1e-9){bestScore=score;bestIndex=index;}
    }
    return bestIndex<0?null:{index:bestIndex};
  }

  const WALL_N=9;
  function wallRaceBlocked(from,to,walls) {
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to>=81||from===to||!Array.isArray(walls)) return true;
    const fr=Math.floor(from/9),fc=from%9,tr=Math.floor(to/9),tc=to%9;
    if(Math.abs(fr-tr)+Math.abs(fc-tc)!==1)return true;
    return walls.some(w=>{
      if(!w||!Number.isInteger(w.r)||!Number.isInteger(w.c))return true;
      if(w.o==='h'){
        return fc===tc && Math.abs(fr-tr)===1 && Math.min(fr,tr)===w.r && (fc===w.c||fc===w.c+1);
      }
      if(w.o==='v'){
        return fr===tr && Math.abs(fc-tc)===1 && Math.min(fc,tc)===w.c && (fr===w.r||fr===w.r+1);
      }
      return true;
    });
  }
  function wallRaceNeighbours(pos,walls) {
    const r=Math.floor(pos/9),c=pos%9,out=[];
    for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const nr=r+dr,nc=c+dc;if(nr<0||nr>=9||nc<0||nc>=9)continue;
      const next=nr*9+nc;if(!wallRaceBlocked(pos,next,walls))out.push(next);
    }
    return out;
  }
  function wallRaceLegalMoves(pos,opponent,walls) {
    if(!Number.isInteger(pos)||pos<0||pos>=81||!Number.isInteger(opponent)||opponent<0||opponent>=81||pos===opponent||!wallRaceValidLayout(walls))return [];
    const r=Math.floor(pos/9),c=pos%9,or=Math.floor(opponent/9),oc=opponent%9,out=[];
    for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const nr=r+dr,nc=c+dc;if(nr<0||nr>=9||nc<0||nc>=9)continue;
      const adjacent=nr*9+nc;if(wallRaceBlocked(pos,adjacent,walls))continue;
      if(adjacent!==opponent){out.push(adjacent);continue;}
      const jr=or+dr,jc=oc+dc;
      if(jr>=0&&jr<9&&jc>=0&&jc<9){const jump=jr*9+jc;if(jump!==pos&&!wallRaceBlocked(opponent,jump,walls)){out.push(jump);continue}}
      const sides=dr!==0?[[0,-1],[0,1]]:[[-1,0],[1,0]];
      for(const [sr,sc] of sides){const rr=or+sr,cc=oc+sc;if(rr<0||rr>=9||cc<0||cc>=9)continue;const diagonal=rr*9+cc;if(diagonal!==pos&&!wallRaceBlocked(opponent,diagonal,walls))out.push(diagonal)}
    }
    return [...new Set(out)].sort((a,b)=>a-b);
  }
  function wallRaceValidWall(wall) {
    return !!wall && Number.isInteger(wall.r) && wall.r>=0 && wall.r<=7 && Number.isInteger(wall.c) && wall.c>=0 && wall.c<=7 && (wall.o==='h'||wall.o==='v');
  }
  function wallRaceValidLayout(walls) {
    if(!Array.isArray(walls)||walls.length>20||!walls.every(wallRaceValidWall))return false;
    for(let i=0;i<walls.length;i++)for(let j=i+1;j<walls.length;j++){
      const a=walls[i],b=walls[j];
      if(a.o===b.o){
        if(a.o==='h'&&a.r===b.r&&Math.abs(a.c-b.c)<=1)return false;
        if(a.o==='v'&&a.c===b.c&&Math.abs(a.r-b.r)<=1)return false;
      }else if(a.r===b.r&&a.c===b.c)return false;
    }
    return true;
  }
  function wallRacePathDistance(start,player,walls) {
    if(!Number.isInteger(start)||start<0||start>=81||![1,2].includes(player)||!wallRaceValidLayout(walls))return Infinity;
    const goal=player===1?0:8,dist=Array(81).fill(Infinity),queue=[start];dist[start]=0;
    for(let head=0;head<queue.length;head++){
      const at=queue[head],r=Math.floor(at/9);if(r===goal)return dist[at];
      for(const next of wallRaceNeighbours(at,walls))if(dist[next]===Infinity){dist[next]=dist[at]+1;queue.push(next)}
    }
    return Infinity;
  }
  function wallRaceCanPlace(walls,r,c,o,pawns=[76,4]) {
    if(!wallRaceValidLayout(walls)||walls.length>=20||!Number.isInteger(r)||!Number.isInteger(c)||r<0||r>7||c<0||c>7||!['h','v'].includes(o)||!Array.isArray(pawns)||pawns.length!==2||pawns.some(x=>!Number.isInteger(x)||x<0||x>=81)||pawns[0]===pawns[1])return false;
    const candidate={r,c,o},next=[...walls,candidate];
    if(!wallRaceValidLayout(next))return false;
    return wallRacePathDistance(pawns[0],1,next)!==Infinity&&wallRacePathDistance(pawns[1],2,next)!==Infinity;
  }
  function wallRaceBotChoice(pawns,walls,remaining,player=2) {
    if(!Array.isArray(pawns)||pawns.length!==2||!Array.isArray(remaining)||remaining.length!==2||![1,2].includes(player)||remaining.some(v=>!Number.isInteger(v)||v<0||v>10)||!wallRaceValidLayout(walls))return null;
    const me=player-1,opponent=1-me,myStart=pawns[me],theirStart=pawns[opponent];
    const baseMine=wallRacePathDistance(myStart,player,walls),baseTheirs=wallRacePathDistance(theirStart,3-player,walls);
    if(!Number.isFinite(baseMine)||!Number.isFinite(baseTheirs))return null;
    const progressWeight=2.7,ownDetourWeight=3.1;
    let best=null,bestScore=-Infinity;
    for(const to of wallRaceLegalMoves(myStart,theirStart,walls)){
      const nextDistance=wallRacePathDistance(to,player,walls);
      if(!Number.isFinite(nextDistance))continue;
      const goal=Math.floor(to/9)===(player===1?0:8);
      const score=goal?100000:(baseMine-nextDistance)*progressWeight;
      if(score>bestScore+1e-9){bestScore=score;best={type:'move',to};}
    }
    const wallCount=remaining[me];
    if(wallCount>0&&walls.length<20){
      const wallCost=.25+.45/wallCount;
      for(let r=0;r<8;r++)for(let c=0;c<8;c++)for(const o of ['h','v']){
        const next=[...walls,{r,c,o}];
        if(!wallRaceValidLayout(next))continue;
        const mine=wallRacePathDistance(myStart,player,next),theirs=wallRacePathDistance(theirStart,3-player,next);
        if(!Number.isFinite(mine)||!Number.isFinite(theirs))continue;
        const ownDetour=mine-baseMine,theirDelay=theirs-baseTheirs;
        const score=theirDelay*progressWeight-ownDetour*ownDetourWeight-wallCost;
        if(score>bestScore+1e-9){bestScore=score;best={type:'wall',r,c,o};}
      }
    }
    return best;
  }


  // Backgammon: player 1 moves toward point 0, player 2 toward point 23.
  const BACKGAMMON_START = Object.freeze((() => {
    const p=Array(24).fill(0);
    p[23]=2;p[12]=5;p[7]=3;p[5]=5;
    p[0]=-2;p[11]=-5;p[16]=-3;p[18]=-5;
    return p;
  })());
  function backgammonInitial() { return {points:BACKGAMMON_START.slice(),bar:[0,0],off:[0,0]}; }
  function backgammonCanBearOff(points,bar,side) {
    if(!Array.isArray(points)||points.length!==24||!Array.isArray(bar)||bar[side-1]!==0)return false;
    return side===1?points.every((v,i)=>v<=0||i<=5):points.every((v,i)=>v>=0||i>=18);
  }
  function backgammonSingleMoves(points,bar,off,side,die) {
    if(!Array.isArray(points)||points.length!==24||!Array.isArray(bar)||bar.length!==2||!Array.isArray(off)||off.length!==2||![1,2].includes(side)||!Number.isInteger(die)||die<1||die>6)return [];
    const out=[],own=side===1?v=>v>0:v=>v<0,blocked=side===1?v=>v<=-2:v=>v>=2;
    if(bar[side-1]>0){
      const to=side===1?24-die:die-1;
      if(!blocked(points[to]))out.push({from:-1,to,die});
      return out;
    }
    const canOff=backgammonCanBearOff(points,bar,side);
    for(let from=0;from<24;from++){
      if(!own(points[from]))continue;
      const to=side===1?from-die:from+die;
      if(to>=0&&to<24){if(!blocked(points[to]))out.push({from,to,die});continue;}
      if(!canOff)continue;
      const exact=side===1?to<0:to>23;
      if(!exact)continue;
      const farther=side===1?Math.max(-1,...points.map((v,i)=>v>0?i:-1)):Math.min(24,...points.map((v,i)=>v<0?i:24));
      const distance=side===1?from+1:24-from;
      if(die===distance||die>distance&&(side===1?from===farther:from===farther))out.push({from,to:-1,die});
    }
    return out;
  }
  function backgammonApplyMove(state,side,move) {
    if(!state||!Array.isArray(state.points)||!Array.isArray(state.bar)||!Array.isArray(state.off)||![1,2].includes(side)||!move||!Number.isInteger(move.die))return null;
    const legal=backgammonSingleMoves(state.points,state.bar,state.off,side,move.die).some(m=>m.from===move.from&&m.to===move.to);
    if(!legal)return null;
    const next={points:state.points.slice(),bar:state.bar.slice(),off:state.off.slice()};
    if(move.from===-1)next.bar[side-1]--;else next.points[move.from]-=side===1?1:-1;
    if(move.to===-1)next.off[side-1]++;
    else {
      const opponent=side===1?2:1, v=next.points[move.to];
      if(side===1&&v===-1||side===2&&v===1){next.points[move.to]=0;next.bar[opponent-1]++;}
      next.points[move.to]+=side===1?1:-1;
    }
    return next;
  }
  function backgammonLegalMoves(state,side,dice) {
    if(!state||!Array.isArray(dice)||dice.length>4||dice.some(d=>!Number.isInteger(d)||d<1||d>6)||![1,2].includes(side))return [];
    const memo=new Map();
    function walk(current,remaining){
      if(!remaining.length)return [[]];
      const key=current.points.join(',')+'|'+current.bar.join(',')+'|'+current.off.join(',')+'|'+remaining.slice().sort().join(',');
      if(memo.has(key))return memo.get(key);
      let sequences=[];
      for(const die of [...new Set(remaining)]){
        const moves=backgammonSingleMoves(current.points,current.bar,current.off,side,die);
        for(const move of moves){
          const next=backgammonApplyMove(current,side,move),rest=remaining.slice(),at=rest.indexOf(die);rest.splice(at,1);
          const tails=walk(next,rest);
          for(const tail of tails)sequences.push([move,...tail]);
        }
      }
      if(!sequences.length)sequences=[[]];
      const max=Math.max(...sequences.map(a=>a.length));
      sequences=sequences.filter(a=>a.length===max);
      memo.set(key,sequences);return sequences;
    }
    let sequences=walk({points:state.points.slice(),bar:state.bar.slice(),off:state.off.slice()},dice.slice());
    const maxLength=Math.max(0,...sequences.map(a=>a.length));
    if(maxLength===1&&dice.length===2&&dice[0]!==dice[1]){
      const high=Math.max(...dice),highMoves=backgammonSingleMoves(state.points,state.bar,state.off,side,high);
      if(highMoves.length)sequences=sequences.filter(a=>a[0]?.die===high);
    }
    const seen=new Set(),out=[];
    for(const seq of sequences){const m=seq[0];if(!m)continue;const key=`${m.from}:${m.to}:${m.die}`;if(!seen.has(key)){seen.add(key);out.push(m)}}
    return out.sort((a,b)=>a.die-b.die||a.from-b.from||a.to-b.to);
  }
  function backgammonValidState(s) {
    if(!s||!Array.isArray(s.points)||s.points.length!==24||s.points.some(v=>!Number.isInteger(v)||v<-15||v>15)||!Array.isArray(s.bar)||s.bar.length!==2||s.bar.some(v=>!Number.isInteger(v)||v<0||v>15)||!Array.isArray(s.off)||s.off.length!==2||s.off.some(v=>!Number.isInteger(v)||v<0||v>15)||![1,2].includes(s.turn)||!Array.isArray(s.dice)||s.dice.length>4||s.dice.some(d=>!Number.isInteger(d)||d<1||d>6)||typeof s.over!=='boolean'||!(s.winner===null||[1,2].includes(s.winner))||(s.moves!==undefined&&(!Number.isSafeInteger(s.moves)||s.moves<0||s.moves>10000)))return false;
    const p1=s.points.reduce((n,v)=>n+Math.max(0,v),0)+s.bar[0]+s.off[0],p2=s.points.reduce((n,v)=>n+Math.max(0,-v),0)+s.bar[1]+s.off[1];
    if(p1!==15||p2!==15)return false;
    if(s.over){
      if(s.winner===null||s.off[s.winner-1]!==15||s.off[2-s.winner]===15||s.dice.length!==0)return false;
      return true;
    }
    return s.winner===null&&s.off.every(v=>v<15)&&(s.dice.length===0||s.dice.length===4||s.dice.length===2||s.dice.length===3||s.dice.length===1);
  }

  const PASSING_CARDS = Object.freeze([
    {id:0,name:'Gale',moves:[[-1,0],[-1,-1],[-1,1]]},{id:1,name:'Bridge',moves:[[0,-2],[0,-1],[0,1]]},
    {id:2,name:'Comet',moves:[[-1,0],[-2,0],[1,0]]},{id:3,name:'Cinder',moves:[[-1,-1],[1,1]]},
    {id:4,name:'Tide',moves:[[-1,1],[0,1],[1,1]]},{id:5,name:'Moss',moves:[[-1,0],[0,-1],[1,0]]},
    {id:6,name:'Kite',moves:[[-2,0],[0,1],[0,-1]]},{id:7,name:'Lantern',moves:[[-1,-1],[-1,1],[1,0]]},
    {id:8,name:'Orbit',moves:[[-2,-1],[-1,1],[1,-1]]},{id:9,name:'Needle',moves:[[-2,0],[-1,-1],[0,1]]},
    {id:10,name:'Moth',moves:[[-1,0],[0,2],[1,-1]]},{id:11,name:'Anchor',moves:[[0,-1],[1,0],[1,1]]},
    {id:12,name:'Ripple',moves:[[-1,0],[0,-1],[0,1],[1,0]]},{id:13,name:'Frost',moves:[[-2,0],[0,-2],[0,2]]},
    {id:14,name:'Echo',moves:[[-1,-1],[1,-1],[-1,1],[1,1]]},{id:15,name:'Spire',moves:[[-2,0],[-1,0],[1,0]]}
  ].map(c=>Object.freeze({...c,moves:Object.freeze(c.moves.map(Object.freeze))})));
  function passingMoves(board,side,hand,cardIndex,from) {
    if(!Array.isArray(board)||board.length!==25||![1,2].includes(side)||!Array.isArray(hand)||!Number.isInteger(cardIndex)||cardIndex<0||cardIndex>=hand.length||!Number.isInteger(from)||from<0||from>=25)return [];
    const card=PASSING_CARDS[hand[cardIndex]];if(!card||Math.sign(board[from])!==(side===1?1:-1))return [];
    const r=Math.floor(from/5),c=from%5,out=[];
    for(const[dr,dc]of card.moves){const rr=r+(side===1?dr:-dr),cc=c+dc;if(rr<0||rr>=5||cc<0||cc>=5)continue;const to=rr*5+cc;if(Math.sign(board[to])===(side===1?1:-1))continue;out.push({card:cardIndex,from,to})}
    return out;
  }
  function passingValidState(s) {
    if(!s||!Array.isArray(s.board)||s.board.length!==25||s.board.some(v=>![-2,-1,0,1,2].includes(v))||!Array.isArray(s.hands)||s.hands.length!==2||s.hands.some(h=>!Array.isArray(h)||h.length!==2||h.some(v=>!Number.isInteger(v)||v<0||v>=16))||!Number.isInteger(s.center)||s.center<0||s.center>=16||!Array.isArray(s.unused)||s.unused.some(v=>!Number.isInteger(v)||v<0||v>=16)||![1,2].includes(s.turn)||typeof s.over!=='boolean'||!(s.winner===null||[1,2].includes(s.winner))||!Number.isSafeInteger(s.moves)||s.moves<0||s.moves>1000)return false;
    const ids=[...s.hands.flat(),s.center,...s.unused];if(ids.length!==16||new Set(ids).size!==16||ids.some(v=>!Number.isInteger(v)))return false;
    const p1=s.board.filter(v=>v>0).length,p2=s.board.filter(v=>v<0).length,p1Master=s.board.includes(2),p2Master=s.board.includes(-2);
    const p1Goal=s.board[2]===2,p2Goal=s.board[22]===-2;
    const expected=p1Goal||!p2Master?1:p2Goal||!p1Master?2:null;
    if(p1>5||p2>5||p1<(p1Master?1:0)||p2<(p2Master?1:0))return false;
    if(!s.over)return p1>=1&&p2>=1&&p1Master&&p2Master&&s.winner===null&&expected===null;
    if(expected===null||s.winner!==expected)return false;
    if(!p1Master)return p1<=4&&p2>=1;
    if(!p2Master)return p1>=1&&p2<=4;
    return p1>=1&&p2>=1;
  }

  function shapeLockCells(shape,orientation,row,col) {
    if(!['L','I'].includes(shape)||!Number.isInteger(orientation)||orientation<0||orientation>3||!Number.isInteger(row)||!Number.isInteger(col))return [];
    let local;
    if(shape==='L'){
      const base=[[0,0],[1,0],[1,1]];local=base;
      for(let i=0;i<orientation;i++)local=local.map(([r,c])=>[c,1-r]);
    }else local=orientation%2===0?[[0,0],[0,1],[0,2]]:[[0,0],[1,0],[2,0]];
    const cells=local.map(([r,c])=>[(row+r)*6+col+c,r+row,c+col]);
    if(cells.some(([,r,c])=>r<0||r>=6||c<0||c>=6))return [];
    return cells.map(([index])=>index);
  }
  function shapeLockScore(board) {
    if(!Array.isArray(board)||board.length!==36)return[0,0];const score=[0,0];
    for(let r=0;r<5;r++)for(let c=0;c<5;c++){
      const v=board[r*6+c];if(v&&v===board[r*6+c+1]&&v===board[(r+1)*6+c]&&v===board[(r+1)*6+c+1])score[v-1]++;
    }
    return score;
  }
  function shapeLockValidState(s) {
    if(!s||!Array.isArray(s.board)||s.board.length!==36||s.board.some(v=>![0,1,2].includes(v))||![1,2].includes(s.turn)||![1,2].includes(s.firstPlayer)||typeof s.over!=='boolean'||!(s.winner===null||[0,1,2].includes(s.winner))||!Number.isSafeInteger(s.placements)||s.placements<0||s.placements>12)return false;
    const p1=s.board.filter(v=>v===1).length,p2=s.board.filter(v=>v===2).length;const n1=p1/3,n2=p2/3,balanced=n1===n2,afterFirst=s.firstPlayer===1?n1===n2+1:n2===n1+1;const expectedTurn=balanced?s.firstPlayer:(s.firstPlayer===1?2:1);if(p1%3||p2%3||n1+n2!==s.placements||!(balanced||afterFirst)||s.turn!==expectedTurn)return false;
    const scores=shapeLockScore(s.board),full=s.board.every(Boolean),hasLegal=['L','I'].some(sh=>Array.from({length:4},(_,o)=>o).some(o=>Array.from({length:6},(_,r)=>r).some(r=>Array.from({length:6},(_,c)=>c).some(c=>{const cells=shapeLockCells(sh,o,r,c);return cells.length===3&&cells.every(i=>s.board[i]===0)}))));
    const winner=scores[0]>=3?1:scores[1]>=3?2:full||!hasLegal?(scores[0]===scores[1]?0:scores[0]>scores[1]?1:2):null;
    return s.over?(winner!==null&&s.winner===winner):s.winner===null&&winner===null;
  }

  const PYRAMID_SIZES=Object.freeze([4,3,2,1]);
  function pyramidIndex(layer,row,col){const size=PYRAMID_SIZES[layer];return Number.isInteger(size)&&Number.isInteger(row)&&Number.isInteger(col)&&row>=0&&row<size&&col>=0&&col<size?row*size+col:-1}
  function pyramidSupported(layers,layer,row,col){
    if(!Array.isArray(layers)||layers.length!==4||!Number.isInteger(layer)||layer<0||layer>3)return false;
    const index=pyramidIndex(layer,row,col);if(index<0||!Array.isArray(layers[layer])||!layers[layer][index])return false;
    if(layer===0)return true;const lower=layers[layer-1],size=PYRAMID_SIZES[layer-1];
    return [[row,col],[row,col+1],[row+1,col],[row+1,col+1]].every(([r,c])=>{const i=r*size+c;return Number.isInteger(lower[i])&&lower[i]!==0});
  }
  function pyramidCanPlace(layers,layer,row,col){
    if(!Array.isArray(layers)||layers.length!==4||!Number.isInteger(layer)||layer<0||layer>3)return false;
    const index=pyramidIndex(layer,row,col);if(index<0||!Array.isArray(layers[layer])||layers[layer][index]!==0)return false;
    if(layer===0)return true;const lower=layers[layer-1],size=PYRAMID_SIZES[layer-1];
    return [[row,col],[row,col+1],[row+1,col],[row+1,col+1]].every(([r,c])=>lower[r*size+c]!==0);
  }
  function pyramidCanRemove(layers,layer,row,col){
    const index=pyramidIndex(layer,row,col);if(index<0||layers[layer][index]===0)return false;if(layer===3)return true;
    const upper=layers[layer+1],size=PYRAMID_SIZES[layer+1];
    for(const[r,c]of [[row-1,col-1],[row-1,col],[row,col-1],[row,col]])if(r>=0&&c>=0&&r<size&&c<size&&upper[r*size+c]!==0)return false;
    return true;
  }
  function pyramidHasSquare(layers,side){
    if(!Array.isArray(layers)||![1,2].includes(side))return false;
    for(let l=0;l<3;l++){const n=PYRAMID_SIZES[l],b=layers[l];for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){const a=[b[r*n+c],b[r*n+c+1],b[(r+1)*n+c],b[(r+1)*n+c+1]];if(a.every(v=>v===side))return true}}
    return false;
  }
  function pyramidValidState(s){
    if(!s||!Array.isArray(s.layers)||s.layers.length!==4||s.layers.some((a,i)=>!Array.isArray(a)||a.length!==PYRAMID_SIZES[i]**2||a.some(v=>![0,1,2].includes(v)))||!Array.isArray(s.reserve)||s.reserve.length!==2||s.reserve.some(v=>!Number.isInteger(v)||v<0||v>15)||![1,2].includes(s.turn)||typeof s.over!=='boolean'||!(s.winner===null||[1,2].includes(s.winner))||!Number.isInteger(s.recallsUsed)||s.recallsUsed<0||s.recallsUsed>2||typeof s.recallAvailable!=='boolean'||typeof s.placedThisTurn!=='boolean'||!Number.isInteger(s.passes)||s.passes<0||s.passes>2)return false;
    for(let l=1;l<4;l++){const n=PYRAMID_SIZES[l];for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(s.layers[l][r*n+c]&&!pyramidSupported(s.layers,l,r,c))return false}
    const onBoard=[1,2].map(side=>s.layers.flat().filter(v=>v===side).length);if(onBoard.some((n,i)=>n+s.reserve[i]!==15))return false;
    if(s.recallAvailable&&s.recallsUsed===0&&!s.placedThisTurn&&!pyramidHasSquare(s.layers,s.turn))return false;
    const top=s.layers[3][0],expected=top||null;
    return s.over?(expected===s.winner&&s.winner!==null||expected===null&&s.winner===0&&s.passes===2):expected===null&&s.winner===null&&s.passes<2;
  }

  function isPowerOfTwoTile(value) {
    return value === 0 || (Number.isSafeInteger(value) && value > 0 && Number.isInteger(Math.log2(value)));
  }
  function isCoop2048Board(board) {
    return Array.isArray(board) && board.length === 4 && board.every(row =>
      Array.isArray(row) && row.length === 4 && row.every(isPowerOfTwoTile));
  }
  function coop2048Slide(board, direction) {
    if (!isCoop2048Board(board) || !['left','right','up','down'].includes(direction)) return null;
    const next = board.map(row => row.slice());
    let merges = 0, mergedValue = 0;
    for (let line = 0; line < 4; line++) {
      const coords = Array.from({length:4}, (_,offset) => {
        if (direction === 'left') return [line, offset];
        if (direction === 'right') return [line, 3-offset];
        if (direction === 'up') return [offset, line];
        return [3-offset, line];
      });
      const values = coords.map(([r,c]) => board[r][c]).filter(Boolean), output = [];
      for (let i = 0; i < values.length; i++) {
        if (values[i] === values[i+1]) {
          const value = values[i] * 2;
          output.push(value); merges++; mergedValue += value; i++;
        } else output.push(values[i]);
      }
      while (output.length < 4) output.push(0);
      coords.forEach(([r,c],i) => { next[r][c] = output[i]; });
    }
    const changed = next.some((row,r) => row.some((value,c) => value !== board[r][c]));
    return {board:next, changed, merges, mergedValue};
  }
  function coop2048Evaluation(board, meta) {
    const values = board.flat(), max = Math.max(...values), empty = values.filter(v => v === 0).length;
    const log = value => value ? Math.log2(value) : 0;
    let smoothness = 0;
    for (let r=0;r<4;r++) for (let c=0;c<4;c++) if (board[r][c]) {
      for (const [rr,cc] of [[r+1,c],[r,c+1]]) if (rr<4&&cc<4&&board[rr][cc]) smoothness += Math.abs(log(board[r][c])-log(board[rr][cc]));
    }
    let monotonicity = 0;
    const lines = [];
    for (let i=0;i<4;i++) {
      lines.push(board[i].map(log));
      lines.push(Array.from({length:4},(_,r)=>log(board[r][i])));
    }
    for (const line of lines) {
      let up=0,down=0;
      for (let i=0;i<3;i++) {
        const diff=line[i+1]-line[i];
        if (diff>0) up+=diff; else down-=diff;
      }
      monotonicity -= Math.min(up,down);
    }
    const corners = [board[0][0],board[0][3],board[3][0],board[3][3]];
    const maxInCorner = corners.includes(max);
    const cornerTerm = maxInCorner ? log(max+1)*12 : -log(max+1)*18;
    return empty*300 + monotonicity*42 - smoothness*8 + meta.merges*26 + log(meta.mergedValue+1)*7 + cornerTerm;
  }
  function coop2048ChooseMove(board) {
    if (!isCoop2048Board(board)) return null;
    const order=['left','up','right','down']; let best=null;
    for (let index=0;index<order.length;index++) {
      const direction=order[index], result=coop2048Slide(board,direction);
      if (!result || !result.changed) continue;
      const evaluation=coop2048Evaluation(result.board,result);
      if (!best || evaluation>best.evaluation) best={direction,evaluation,merges:result.merges,mergedValue:result.mergedValue};
    }
    return best ? Object.freeze(best) : null;
  }


  // Toybox expansion: a compact, public-state ring-out duel and a shared
  // block-placement co-op. These rules are pure so local, bot and online play
  // all resolve the same legal actions and snapshots.
  const SUMO_SIZE = 5;
  const SUMO_DIRECTIONS = Object.freeze([[-1,0],[1,0],[0,-1],[0,1]].map(pair=>Object.freeze(pair)));
  function sumoInitial(firstPlayer=1) {
    if (![1,2].includes(firstPlayer)) return null;
    const board=Array(SUMO_SIZE*SUMO_SIZE).fill(0);
    board[11]=1; board[13]=2;
    return {board,turn:firstPlayer,over:false,winner:null,moves:0};
  }
  function sumoValidState(state) {
    if(!state||Object.keys(state).sort().join(',')!=='board,moves,over,turn,winner'||
      !Array.isArray(state.board)||state.board.length!==25||state.board.some(v=>![0,1,2].includes(v))||
      ![1,2].includes(state.turn)||typeof state.over!=='boolean'||
      !(state.winner===null||[1,2].includes(state.winner))||
      !Number.isSafeInteger(state.moves)||state.moves<0||state.moves>500)return false;
    const p1=state.board.filter(v=>v===1).length,p2=state.board.filter(v=>v===2).length;
    return state.over ? state.winner===1&&p1===1&&p2===0 || state.winner===2&&p2===1&&p1===0
      : state.winner===null&&p1===1&&p2===1;
  }
  function sumoMoves(state,side=state?.turn) {
    if(!sumoValidState(state)||state.over||side!==state.turn)return [];
    const from=state.board.indexOf(side),row=Math.floor(from/5),col=from%5,out=[];
    for(const [dr,dc] of SUMO_DIRECTIONS) {
      const r=row+dr,c=col+dc;
      if(r<0||r>=5||c<0||c>=5)continue;
      const to=r*5+c,target=state.board[to];
      if(target===0){out.push({from,to,pushTo:null});continue}
      if(target!==3-side)continue;
      const pr=r+dr,pc=c+dc;
      if(pr<0||pr>=5||pc<0||pc>=5){out.push({from,to,pushTo:-1});continue}
      const pushTo=pr*5+pc;
      if(state.board[pushTo]===0)out.push({from,to,pushTo});
    }
    return out;
  }
  function sumoApply(state,side,action) {
    if(!sumoValidState(state)||state.over||side!==state.turn||!action||
      !Number.isInteger(action.from)||!Number.isInteger(action.to))return null;
    const move=sumoMoves(state,side).find(m=>m.from===action.from&&m.to===action.to&&
      (m.pushTo===null?action.pushTo===null:m.pushTo===action.pushTo));
    if(!move)return null;
    const next={...state,board:state.board.slice(),moves:state.moves+1};
    next.board[move.from]=0;
    next.board[move.to]=side;
    if(move.pushTo===-1){next.over=true;next.winner=side}
    else {
      if(Number.isInteger(move.pushTo))next.board[move.pushTo]=3-side;
      next.turn=3-side;
    }
    return next;
  }
  function sumoBotChoice(state,side=state?.turn) {
    const moves=sumoMoves(state,side);
    if(!moves.length)return null;
    const edgeDistance=pos=>{const r=Math.floor(pos/5),c=pos%5;return Math.min(r,4-r,c,4-c)};
    const manhattan=(a,b)=>Math.abs(Math.floor(a/5)-Math.floor(b/5))+Math.abs(a%5-b%5);
    let best=null,bestScore=-Infinity;
    for(const move of moves){
      const next=sumoApply(state,side,move);
      if(!next)continue;
      if(next.over)return move;
      const me=next.board.indexOf(side),rival=next.board.indexOf(3-side);
      const score=(2-edgeDistance(rival))*20+edgeDistance(me)*4-manhattan(me,rival)*1.25+
        (move.pushTo!==null?12:0);
      if(score>bestScore){bestScore=score;best=move}
    }
    return best;
  }

  const BLOCK_CREW_SIZE=8;
  const BLOCK_CREW_SHAPES=Object.freeze([
    [[0,0]],
    [[0,0],[0,1]],
    [[0,0],[0,1],[0,2]],
    [[0,0],[0,1],[0,2],[0,3]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[1,0],[1,1]],
    [[0,0],[1,0],[2,0],[2,1]],
    [[0,0],[0,1],[0,2],[1,1]],
    [[0,1],[0,2],[1,0],[1,1]],
    [[0,0],[0,1],[1,1],[1,2]],
    [[0,0],[1,0],[2,0],[2,1],[2,2]],
    [[0,0],[0,1],[0,2],[1,0],[1,2]]
  ].map(shape=>Object.freeze(shape.map(point=>Object.freeze(point)))));
  function blockCrewShapeCoords(shape,rotation=0) {
    if(!Number.isInteger(shape)||shape<0||shape>=BLOCK_CREW_SHAPES.length||
      !Number.isInteger(rotation)||rotation<0||rotation>3)return [];
    let points=BLOCK_CREW_SHAPES[shape].map(([r,c])=>[r,c]);
    for(let i=0;i<rotation;i++)points=points.map(([r,c])=>[c,-r]);
    const minR=Math.min(...points.map(p=>p[0])),minC=Math.min(...points.map(p=>p[1]));
    return points.map(([r,c])=>[r-minR,c-minC]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  }
  function blockCrewCells(shape,rotation,row,col) {
    if(!Number.isInteger(row)||!Number.isInteger(col))return [];
    const coords=blockCrewShapeCoords(shape,rotation);
    if(!coords.length)return [];
    const points=coords.map(([r,c])=>[row+r,col+c]);
    if(points.some(([r,c])=>r<0||r>=8||c<0||c>=8))return [];
    return points.map(([r,c])=>r*8+c);
  }
  function blockCrewCanPlace(board,shape,rotation,row,col) {
    if(!Array.isArray(board)||board.length!==64||board.some(v=>![0,1,2].includes(v)))return false;
    const cells=blockCrewCells(shape,rotation,row,col);
    return cells.length>0&&cells.every(i=>board[i]===0);
  }
  function blockCrewLegalPlacements(board,tray,used=[false,false,false]) {
    if(!Array.isArray(tray)||tray.length!==3||!Array.isArray(used)||used.length!==3)return [];
    const out=[];
    for(let slot=0;slot<3;slot++){
      if(used[slot])continue;
      for(let rotation=0;rotation<4;rotation++)for(let row=0;row<8;row++)for(let col=0;col<8;col++)
        if(blockCrewCanPlace(board,tray[slot],rotation,row,col))out.push({slot,shape:tray[slot],rotation,row,col});
    }
    return out;
  }
  function blockCrewStateShapeValid(state) {
    if(!state||Object.keys(state).sort().join(',')!=='board,deck,deckIndex,lastClearCount,lines,over,placements,score,tray,turn,used,winner'||
      !Array.isArray(state.board)||state.board.length!==64||state.board.some(v=>![0,1,2].includes(v))||
      !Array.isArray(state.deck)||state.deck.length<3||state.deck.length>240||state.deck.length%3!==0||
      state.deck.some(v=>!Number.isInteger(v)||v<0||v>=BLOCK_CREW_SHAPES.length)||
      !Number.isInteger(state.deckIndex)||state.deckIndex<0||state.deckIndex>state.deck.length-3||state.deckIndex%3!==0||
      !Array.isArray(state.tray)||state.tray.length!==3||state.tray.some((v,i)=>v!==state.deck[state.deckIndex+i])||
      !Array.isArray(state.used)||state.used.length!==3||state.used.some(v=>typeof v!=='boolean')||
      ![1,2].includes(state.turn)||typeof state.over!=='boolean'||!(state.winner===null||state.winner===0)||
      !Number.isSafeInteger(state.score)||state.score<0||state.score>1000000||
      !Number.isSafeInteger(state.lines)||state.lines<0||state.lines>10000||
      !Number.isSafeInteger(state.placements)||state.placements<0||state.placements>10000||
      !Number.isSafeInteger(state.lastClearCount)||state.lastClearCount<0||state.lastClearCount>16)return false;
    return state.over ? state.winner===0 : state.winner===null;
  }
  function blockCrewValidState(state) {
    return blockCrewStateShapeValid(state) &&
      (state.over || blockCrewLegalPlacements(state.board,state.tray,state.used).length>0);
  }
  function blockCrewApply(state,side,action) {
    if(!blockCrewStateShapeValid(state)||state.over||side!==state.turn||!action||
      action.type!=='place'||!Number.isInteger(action.slot)||action.slot<0||action.slot>2||
      !Number.isInteger(action.rotation)||action.rotation<0||action.rotation>3||
      !Number.isInteger(action.row)||!Number.isInteger(action.col)||state.used[action.slot]||
      (action.shape!==undefined&&action.shape!==state.tray[action.slot])||
      Object.keys(action).some(key=>!['type','slot','shape','rotation','row','col'].includes(key))||
      !blockCrewCanPlace(state.board,state.tray[action.slot],action.rotation,action.row,action.col))return null;
    const next={...state,board:state.board.slice(),deck:state.deck.slice(),tray:state.tray.slice(),used:state.used.slice()};
    const cells=blockCrewCells(action.shape===undefined?state.tray[action.slot]:action.shape,action.rotation,action.row,action.col);
    for(const index of cells)next.board[index]=side;
    const rows=[],cols=[];
    for(let r=0;r<8;r++)if(next.board.slice(r*8,r*8+8).every(Boolean))rows.push(r);
    for(let c=0;c<8;c++)if(Array.from({length:8},(_,r)=>next.board[r*8+c]).every(Boolean))cols.push(c);
    if(rows.length||cols.length){
      for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(rows.includes(r)||cols.includes(c))next.board[r*8+c]=0;
    }
    const cleared=rows.length+cols.length;
    next.lastClearCount=cleared;
    next.lines+=cleared;
    next.score+=cells.length+cleared*10+Math.max(0,cleared-1)*5;
    next.placements++;
    next.used[action.slot]=true;
    next.turn=3-side;
    if(next.used.every(Boolean)){
      if(next.deckIndex+6<=next.deck.length){
        next.deckIndex+=3;
        next.tray=next.deck.slice(next.deckIndex,next.deckIndex+3);
        next.used=[false,false,false];
      }else{next.over=true;next.winner=0}
    }
    if(!next.over&&blockCrewLegalPlacements(next.board,next.tray,next.used).length===0){
      next.over=true;next.winner=0;
    }
    return next;
  }
  function blockCrewBotChoice(state,side=state?.turn) {
    if(!blockCrewValidState(state)||state.over||side!==state.turn)return null;
    const candidates=blockCrewLegalPlacements(state.board,state.tray,state.used);
    let best=null,bestScore=-Infinity;
    for(const action of candidates){
      const next=blockCrewApply(state,side,{...action,type:'place'});
      if(!next)continue;
      const options=next.over?0:blockCrewLegalPlacements(next.board,next.tray,next.used).length;
      let nearlyComplete=0,occupied=0;
      for(const value of next.board)if(value)occupied++;
      for(let r=0;r<8;r++){const n=next.board.slice(r*8,r*8+8).filter(Boolean).length;if(n>=6)nearlyComplete+=(n-5)*1.8}
      for(let c=0;c<8;c++){let n=0;for(let r=0;r<8;r++)if(next.board[r*8+c])n++;if(n>=6)nearlyComplete+=(n-5)*1.8}
      const score=(next.score-state.score)*2.5+next.lastClearCount*24+options*.55+nearlyComplete-occupied*.08-(next.over?18:0);
      if(score>bestScore){bestScore=score;best={...action,type:'place'}}
    }
    return best;
  }

  const api=Object.freeze({RANK_LABELS,SUIT_LABELS,SUIT_GLYPHS,makeItalianDeck,validCard,cardLabel,briscolaPoints,briscolaStrength,briscolaFirstWins,briscolaTrickPoints,scopaCardValue,scopaCaptureOptions,scopaHasCapture,scopaCaptureValid,scopaPrimieraValue,scopaScore,scopaAwardPoints,scopaBotChoice,briscolaBotChoice,WALL_N,wallRaceBlocked,wallRaceNeighbours,wallRaceLegalMoves,wallRaceValidWall,wallRaceValidLayout,wallRacePathDistance,wallRaceCanPlace,wallRaceBotChoice,BACKGAMMON_START,backgammonInitial,backgammonCanBearOff,backgammonSingleMoves,backgammonApplyMove,backgammonLegalMoves,backgammonValidState,PASSING_CARDS,passingMoves,passingValidState,shapeLockCells,shapeLockScore,shapeLockValidState,PYRAMID_SIZES,pyramidIndex,pyramidSupported,pyramidCanPlace,pyramidCanRemove,pyramidHasSquare,pyramidValidState,coop2048Slide,coop2048ChooseMove,SUMO_SIZE,sumoInitial,sumoValidState,sumoMoves,sumoApply,sumoBotChoice,BLOCK_CREW_SIZE,BLOCK_CREW_SHAPES,blockCrewShapeCoords,blockCrewCells,blockCrewCanPlace,blockCrewLegalPlacements,blockCrewValidState,blockCrewApply,blockCrewBotChoice});
  root.DUO_GAME_RULES=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
