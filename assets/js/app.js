(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const categories = {brand: 'Brand identity', social: 'Social creatives', print: 'Packaging'};
  const projects = [
    {
      id:'iowa', title:'Iowa Fashion', category:'brand', year:2025, height:11344,
      description:'A fine serif wordmark, warm orange and cream carry through the boutique’s garment tags, shopping bags, stationery and storefront.'
    },
    {
      id:'mikka', title:'Mikka', category:'brand', year:2025, height:12287,
      description:'Two chairs facing away from each other inspired the double K in Mikka’s wordmark. The same shape becomes a standalone symbol for signage, furniture labels and digital layouts.'
    },
    {
      id:'spiceandgrill', folder:'spice-and-grill', title:'Spice & Grill', category:'social', year:2026, count:6,
      description:'Food and drink campaigns for Spice & Grill and Chai Spot. I paired Malayalam lettering with close views of familiar dishes, from an Onam lunch to a glass of chai.'
    },
    {
      id:'retail-campaign', folder:'mattermind', title:'Mattermind', category:'social', year:2026, count:7,
      description:'Restaurant and office interiors shown in miniature, from a room balanced on a palm to a workspace inside a light bulb. A series of social posts for a UAE fit-out company.'
    },
    {
      id:'neza-identity', folder:'neza', title:'Neza', category:'brand', year:2025, height:4864,
      description:'A rising bar chart forms the letter N for Neza Tax & Accounting. The guidelines show how the mark works across backgrounds, reception signage and wayfinding.'
    },
    {
      id:'dnp', title:'DNP Events', category:'social', year:2026, count:6,
      description:'Concert announcements, artist features and countdown posters for DNP. The Athiradi series brings Onam imagery into the lights and colours of a DJ set.'
    },
    {
      id:'supertainer', title:'Supertainer', category:'social', year:2026, count:6,
      description:'Social campaigns for Supertainer and Prima, using shipping containers, ports and vessels to tell a different story for each occasion.'
    },
    {
      id:'Spc', folder:'speciality', title:'Speciality Polyclinic', category:'social', year:2026, count:6,
      description:'A Malayalam campaign for Koyilandy Speciality Polyclinic. Each poster pairs a direct question or headline with a single visual idea for a medical service.'
    },
    {
      id:'solstice-print', folder:'bhumika', title:'Bhumika Herbals', category:'print', year:2024, count:2,
      url:'https://bhumikaherbals.com/',
      description:'Packaging for two hair oils. The rosemary carton and bottle share a green and cream palette, while a deep burgundy label distinguishes the dandruff oil.'
    }
  ];
  const arrow = '<svg class="ne" aria-hidden="true"><use href="#arrow"/></svg>';
  const pad = n => String(n).padStart(2,'0');
  const header = $('.header');
  const menu = $('.menu');
  const dialog = $('dialog');
  const gallery = $('.projects');
  const filters = [...document.querySelectorAll('[data-filter]')];
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove('waiting');
      observer.unobserve(entry.target);
    }
  }, {rootMargin:'0px 0px 50px 0px'}) : null;

  function reveal(item) {
    if (!observer || reduced.matches) return;
    item.classList.add('waiting');
    observer.observe(item);
  }
  document.querySelectorAll('.reveal').forEach(reveal);

  function toggleMenu(open) {
    header.classList.toggle('open',open);
    menu.setAttribute('aria-expanded',String(open));
  }
  menu.onclick = () => {
    const open=!header.classList.contains('open');
    toggleMenu(open);
    if(open) $('nav a').focus({preventScroll:true});
  };
  document.addEventListener('click',event => {
    if (!menu.contains(event.target)) toggleMenu(false);
  });
  document.addEventListener('keydown',event => {
    if(event.key==='Escape' && header.classList.contains('open')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  header.addEventListener('focusin',()=> header.classList.remove('away'));
  header.addEventListener('focusout',event => {
    if (!header.contains(event.relatedTarget)) toggleMenu(false);
  });

  const links = [...document.querySelectorAll('nav a')];
  const sections = links.map(link => $(link.hash));
  let last = 0;
  function updateNav(){
    const y = Math.max(0,scrollY);
    if(Math.abs(y-last) > 6 || y < 24) {
      header.classList.toggle('away', y > 160 && y > last && !header.matches('.open,:focus-within') && !reduced.matches);
      last = y;
    }
    header.classList.toggle('scrolled',y>60);
    sections.forEach((section,i) => {
      const {top,bottom} = section.getBoundingClientRect();
      if(top<=120 && bottom>120) links[i].setAttribute('aria-current','location');
      else links[i].removeAttribute('aria-current');
    });
  }
  let pending = false;
  window.addEventListener('scroll',()=>{
    if (pending) return;
    pending=true;
    requestAnimationFrame(()=>{updateNav();pending=false});
  },{passive:true});
  window.addEventListener('resize',updateNav);

  const tiles = projects.map(project => {
    const {id,title,category,year,folder=id} = project;
    const tile = document.createElement('a');
    tile.className='project reveal';
    tile.href='#'+id;
    let image;
    if(category==='print'){
      tile.classList.add('duo');
      image=`<span class="thumb"><img width="1080" height="1080" alt="" loading="lazy" src="assets/work/${folder}/01.webp"><img width="1080" height="1080" alt="" loading="lazy" src="assets/work/${folder}/02.webp"></span>`;
    }else{
      image=`<span class="thumb"><img width="1000" height="800" alt="" loading="lazy" decoding="async"
        srcset="assets/work/${folder}/cover-560.webp 560w, assets/work/${folder}/cover-1000.webp 1000w"
        sizes="(max-width:620px) 88vw, (max-width:1960px) 43vw, 840px"
        src="assets/work/${folder}/cover-1000.webp"></span>`;
    }
    tile.setAttribute('aria-haspopup','dialog');
    tile.addEventListener('click',e=>{
      if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      history.pushState({project:true},'',tile.hash);
      show(project);
    });
    tile.innerHTML=image+`<span class="caption"><span><span class="title">${title}</span>
      <span class="category">${categories[category]} · ${year}</span></span>${arrow}</span>`;
    gallery.append(tile);
    reveal(tile);
    return tile;
  });

  let filter = 'all';
  filters.forEach(button => button.onclick = () => {
    if(filter===button.dataset.filter) return;
    filter=button.dataset.filter;
    filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    let count=0;
    tiles.forEach((tile,i)=>{
      tile.hidden = filter!=='all' && projects[i].category!==filter;
      if(tile.hidden) return;
      tile.classList.remove('waiting');
      observer?.unobserve(tile);
      if(!reduced.matches) tile.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],
        {duration:460,delay:Math.min(4,count)*45,easing:'cubic-bezier(.2,.76,.18,1)',fill:'backwards'});
      count++;
    });
    $('#results').textContent=count+' project'+(count===1?'':'s');
    updateNav();
  });

  // Tall brand manuals are served in adjacent sections, sharing one pixel grid.
  function pages(project) {
    const {height,count,folder=project.id,title} = project;
    return Array.from({length:height?Math.ceil(height/2000):count},(_,i)=>{
      const n=pad(i+1);
      const path=`assets/work/${folder}/${n}.webp`;
      const w=height ? 1440 : 1080;
      let h=1350;
      if(height) h=Math.min(2000,height-i*2000);
      else if(folder==='bhumika') h=1080;
      else if(folder==='spice-and-grill' && i===0) h=1440;
      return `<img src="${path}" width="${w}" height="${h}" loading="${i===0?'eager':'lazy'}" decoding="async" alt="${title} ${height?'brand guidelines, section':folder==='bhumika'?'oil packaging':'poster'} ${i+1}">`;
    }).join('');
  }
  let current;
  function show(project) {
    current=project;
    const article=$('article');
    article.innerHTML=`<div class="case-head">
      <p class="micro">${categories[project.category]} &nbsp; / &nbsp; ${project.year}</p>
      <h2 id="case-title">${project.title}<i>.</i></h2>
      <p>${project.description}</p></div>
      <div class="gallery ${project.height?'':'posters'}">${pages(project)}</div>
      ${project.url?`<div class="product-link"><a class="text-link" href="${project.url}" target="_blank" rel="noopener">Full product range ${arrow}</a></div>`:''}`;
    if(!dialog.open) dialog.showModal();
    else if(!reduced.matches) article.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:430,easing:'ease-out'});
    dialog.scrollTop=0;
    $('#close').focus({preventScroll:true});
  }
  function closeProject() {
    if(history.state?.project) history.back();
    else {
      history.replaceState(null,'','#work');
      dialog.close();
      $('#work').scrollIntoView({behavior:'instant'});
    }
  }
  function followLocation(){
    const project=projects.find(p=>'#'+p.id===location.hash);
    if(project) show(project);
    else if(dialog.open) dialog.close();
  }
  $('#close').onclick=closeProject;
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeProject()});
  dialog.addEventListener('close',()=>{if(!dialog.open) $('article').replaceChildren()});
  document.querySelectorAll('[data-next]').forEach(button=>button.onclick=()=>{
    const matches=projects.filter(p=>filter==='all'||p.category===filter);
    const available=matches.length>1 && matches.includes(current)?matches:projects;
    const next=available[(available.indexOf(current)+1)%available.length];
    history.replaceState(history.state,'','#'+next.id);
    show(next);
  });
  window.addEventListener('popstate',followLocation);
  followLocation();
  updateNav();

  const clock=new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata',hour12:true});
  const time=()=>$('#clock').textContent='· '+clock.format(new Date());
  time();
  setInterval(time,15000);
  let clearToast;
  document.querySelectorAll('[data-copy]').forEach(button=>{
    const label=button.dataset.copy;
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16H3V4q0-1 1-1h12v1"/></svg>';
    button.onclick=async()=>{
      const link=button.previousElementSibling;
      try{
        await navigator.clipboard.writeText(link.textContent);
        $('.toast').textContent=label==='email'?'Email copied':'Phone number copied';
      }catch{
        const range=document.createRange();
        range.selectNodeContents(link);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        $('.toast').textContent='Selected for copying';
      }
      clearTimeout(clearToast);
      clearToast=setTimeout(()=>$('.toast').textContent='',2000);
    };
  });
})();
