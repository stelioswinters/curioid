/* Optional, local-only creative nudge. No streaks, rewards, reminders or tracking. */
(() => {
  'use strict';
  const root = document.querySelector('[data-daily-spark]');
  if (!root || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';
  const ideas = Object.freeze([
    {title:'Make a tiny poster for an imaginary event',description:'Choose three colours, one bold title and one shape. Give the event a date and a place that cannot exist.',projectId:'color-alchemist',world:'COLOR LAB'},
    {title:'Make an eight-beat loop with a clear ending',description:'Create a short rhythm with a beginning, one surprise and a satisfying final beat. Stop when it feels complete.',projectId:'echonoise-os',world:'ECHONOiSE STUDIO'},
    {title:'Invent a food combination with a story',description:'Combine three ingredients that do not usually meet. Give the dish a name and a one-line origin story.',projectId:'food-alchemy',world:'FOOD FOUNDRY'},
    {title:'Turn a messy idea into three clear steps',description:'Write the outcome you want, then break it into three small actions that could be started today.',projectId:'hypnograft',world:'HYPNOGRAFT'},
    {title:'Create a creature with one unusual adaptation',description:'Imagine a creature that lives somewhere unexpected. Give it one adaptation that changes how it moves or survives.',projectId:'curioids',world:'CURIOIDS'},
    {title:'Connect two ideas that should not belong together',description:'Pick two unrelated subjects and invent a useful or delightful bridge between them.',projectId:'aether-os',world:'AETHER'},
    {title:'Give a photograph a new atmosphere',description:'Choose one image and make a small edit that changes its mood without hiding what it is.',projectId:'umbra-os',world:'UMBRA STUDIO'},
    {title:'Design a small game rule',description:'Take a familiar game and add one rule that creates a new decision without making the game harder to learn.',projectId:'duo',world:'DUO'},
    {title:'Build a three-step browser workflow',description:'Find a repeated digital task and sketch three steps that would make it easier, safer or faster.',projectId:'vanta-deck',world:'VANTA DECK'},
    {title:'Make a tiny retro computer room',description:'Give a fictional computer three shortcuts, one odd utility and a wallpaper with a story.',projectId:'dead-interface',world:'DOORS98'},
    {title:'Create a pattern from one simple shape',description:'Repeat, rotate and vary a single form until it becomes a texture you would use on a real object.',projectId:'texture-press',world:'IMAGE LAB'},
    {title:'Imagine a museum object from the future',description:'Describe an ordinary object from a future that never happened. Give it a title and an acquisition note.',projectId:'museum-almost',world:'STRANGE ARCHIVES'},
    {title:'Make a visual experiment with one variable',description:'Open a visual tool, change one setting at a time and keep the result that surprises you most.',projectId:'vanta-deck',world:'VANTA DECK'},
    {title:'Create a small world with three rules',description:'Choose one place, one resource and one limitation. Describe what kind of life could emerge there.',projectId:'kineta-hyperion',world:'KINETA / HYPERION'},
    {title:'Design a better personal workspace',description:'Sketch a calm desktop with only the three tools you actually need for one task.',projectId:'sandbox-os',world:'SANDBOX'},
    {title:'Write a message from a missing place',description:'Write four lines from a place that has vanished from every map. Leave one detail unexplained.',projectId:'missing-minutes',world:'STRANGE ARCHIVES'},
    {title:'Make a sound that feels like a location',description:'Use a few tones or textures to suggest a place without using a recognisable melody.',projectId:'frequency-garden',world:'SOUND GARDEN'},
    {title:'Give an ordinary object an impossible purpose',description:'Choose something on your desk and invent one use that would make sense in a different universe.',projectId:'idea-tumbler',world:'IDEA TUMBLER'},
    {title:'Make a useful colour system',description:'Choose a base colour and derive roles for background, text, action, warning and quiet details.',projectId:'color-alchemist',world:'COLOR LAB'},
    {title:'Play one short game with a new constraint',description:'Choose a quick game and try a new constraint that makes the next round feel different.',projectId:'spark-palace',world:'SPARK PALACE'},
    {title:'Build a tiny route through an unfamiliar place',description:'Describe three stops, one useful discovery and one surprising detour.',projectId:'pocket-universe',world:'GAMES'},
    {title:'Make a six-frame visual sequence',description:'Show one small change across six frames. Keep the camera still and make the progression readable.',projectId:'sprite-sheet-studio',world:'SPRITE SHEET STUDIO'},
    {title:'Turn a question into a small experiment',description:'Write a question, change one condition and decide what observation would count as an interesting result.',projectId:'kineta-hyperion',world:'KINETA / HYPERION'},
    {title:'Create a quiet two-minute reset',description:'Clear one small surface, breathe slowly and decide the next single thing worth doing.',projectId:'vanta-deck',world:'VANTA DECK'}
  ]);
  const titleNode=root.querySelector('[data-daily-title]');
  const descriptionNode=root.querySelector('[data-daily-description]');
  const dateNode=root.querySelector('[data-daily-date]');
  const worldNode=root.querySelector('[data-daily-world]');
  const statusNode=root.querySelector('[data-daily-status]');
  const openButton=root.querySelector('[data-daily-open]');
  const anotherButton=root.querySelector('[data-daily-complete]');
  let selected=0;
  const localDayIndex=()=>{
    const now=new Date();
    const start=new Date(now.getFullYear(),0,0);
    return Math.floor((now-start)/86400000)%ideas.length;
  };
  const render=()=>{
    const item=ideas[selected];
    if(titleNode)titleNode.textContent=item.title;
    if(descriptionNode)descriptionNode.textContent=item.description;
    if(dateNode)dateNode.textContent='OPTIONAL IDEA';
    if(worldNode)worldNode.textContent=item.world;
    if(statusNode)statusNode.textContent='No streaks, rewards, reminders or progress tracking. Take the idea, change it or ignore it.';
    if(anotherButton)anotherButton.textContent='Another idea';
  };
  selected=localDayIndex();
  openButton?.addEventListener('click',()=>{
    const item=ideas[selected];
    if(typeof window.CurioidNavigateToProject!=='function'){
      if(statusNode)statusNode.textContent='The project launcher is still loading. Try again in a moment.';
      return;
    }
    window.CurioidNavigateToProject(item.projectId);
  });
  anotherButton?.addEventListener('click',()=>{
    selected=(selected+1)%ideas.length;
    render();
  });
  render();
})();
