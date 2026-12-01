/*
 * Páginas públicas do app ArtyRun: /p/ (registro), /artista/ (perfil artístico)
 * e /desafio/ (desafio oficial). Pessoas sem conta veem SÓ o que o autor deixou
 * público. Quem decide é o servidor (função `public-content`): visibilidade,
 * moderação, desligamento em produção e limite de acessos. Esta página só exibe.
 *
 * Segurança:
 * - Nenhuma chave no navegador. A função não aceita listagens, só um item por id.
 * - O parâmetro `env` escolhe APENAS qual servidor consultar (dev para testes).
 *   Produção ainda não tem endereço configurado: sem `env=dev`, a página mostra
 *   "indisponível". Nada no endereço muda permissões.
 * - Texto do usuário entra só por textContent (nunca innerHTML).
 * - Sem cookies, sem referrer, sem cache, sem recursos externos além do servidor.
 */
(function () {
  'use strict';

  var ENDPOINTS = {
    dev: 'https://hvicnukxvonefpscseng.supabase.co/functions/v1/public-content',
    // prod: definido no lançamento, depois do gate de moderação (S6).
  };

  var params = new URLSearchParams(location.search);
  var env = params.get('env') === 'dev' ? 'dev' : 'prod';
  var endpoint = ENDPOINTS[env];
  var kind = document.body.getAttribute('data-kind');
  var id = (params.get('id') || '').trim().toLowerCase();
  var main = document.getElementById('main');
  var state = document.getElementById('state');

  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var PUBLIC_ID = /^[a-z2-9]{12}$/;

  if (env === 'dev') document.getElementById('env').hidden = false;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function link(path, value) {
    return path + '?id=' + encodeURIComponent(value) + (env === 'dev' ? '&env=dev' : '');
  }

  function date(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00:00'));
  }

  function plural(n, one, other) {
    return n === 1 ? one : other;
  }

  function flower() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'mark');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#flower');
    svg.appendChild(use);
    return svg;
  }

  function defaultArt(withText) {
    var box = el('div', 'default');
    box.appendChild(flower());
    if (withText) box.appendChild(el('span', null, 'arte é hábito.'));
    return box;
  }

  function image(url, alt) {
    if (!url) return null;
    var img = el('img');
    img.src = url;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    return img;
  }

  function unavailable(message) {
    state.textContent = message || 'Este conteúdo não está disponível. Ele pode ter se tornado privado ou sido removido.';
    state.hidden = false;
  }

  function renderPost(d) {
    document.title = d.activity + ' de ' + d.author_name + ' | ArtyRun';
    var card = el('article', 'post');
    var author = el('a', 'author');
    author.href = link('/artista/', d.author_public_id);
    author.appendChild(el('span', 'avatar', (d.author_name || '·').charAt(0).toUpperCase()));
    var who = el('div');
    who.appendChild(el('strong', null, d.author_name));
    who.appendChild(el('span', null, d.activity + ' · ' + d.minutes + ' min · ' + date(d.practice_date)));
    author.appendChild(who);
    card.appendChild(author);

    var photo = el('div', 'photo');
    var img = image(d.media_url, 'Foto do registro de ' + d.activity);
    photo.appendChild(img || defaultArt(true));
    card.appendChild(photo);
    if (d.caption) card.appendChild(el('p', 'caption', d.caption));

    main.appendChild(el('div', 'eyebrow', 'Registro de prática'));
    main.appendChild(el('h1', 'title', d.activity));
    main.appendChild(card);
  }

  function renderArtist(d) {
    document.title = d.display_name + ' | ArtyRun';
    main.appendChild(el('div', 'eyebrow', 'Perfil artístico'));
    main.appendChild(el('h1', 'title', d.display_name || 'Artista'));
    if (d.bio) main.appendChild(el('p', 'bio', d.bio));
    main.appendChild(el('p', 'meta', d.public_count + plural(d.public_count, ' registro público', ' registros públicos')));
    if (d.practices && d.practices.length) {
      var chips = el('div', 'chips');
      d.practices.forEach(function (p) {
        chips.appendChild(el('span', 'chip', p));
      });
      main.appendChild(chips);
    }
    var grid = el('div', 'grid');
    (d.posts || []).forEach(function (p) {
      var a = el('a');
      a.href = link('/p/', p.id);
      a.setAttribute('aria-label', p.activity + ', ' + p.minutes + ' min, ' + date(p.practice_date));
      a.appendChild(image(p.thumb_url, '') || defaultArt(false));
      grid.appendChild(a);
    });
    main.appendChild(grid);
  }

  function renderChallenge(d) {
    document.title = d.name + ' | Desafio ArtyRun';
    main.appendChild(el('div', 'eyebrow', 'Desafio oficial ArtyRun'));
    main.appendChild(el('h1', 'title', d.name));
    if (d.description) main.appendChild(el('p', 'bio', d.description));
    var goal = el('div', 'goal');
    goal.appendChild(el('strong', null, d.target_days + plural(d.target_days, ' dia', ' dias')));
    goal.appendChild(el('span', null, 'de prática entre ' + date(d.start_date) + ' e ' + date(d.end_date) + '. Cada dia com registro conta 1 ponto; foto não é obrigatória.'));
    main.appendChild(goal);
    main.appendChild(el('p', 'meta', d.all_activities ? 'Vale qualquer prática artística.' : 'Vale: ' + (d.activities || []).join(', ') + '.'));
    main.appendChild(el('p', 'meta', d.participants + plural(d.participants, ' pessoa participando', ' pessoas participando')));
    if (d.ended) main.appendChild(el('p', 'meta', 'Este desafio já terminou.'));
  }

  var valid = (kind === 'artist' ? PUBLIC_ID : UUID).test(id);
  if (!endpoint || !valid || ['post', 'artist', 'challenge'].indexOf(kind) < 0) {
    unavailable();
    return;
  }

  fetch(endpoint + '?kind=' + encodeURIComponent(kind) + '&id=' + encodeURIComponent(id), {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  })
    .then(function (r) {
      return r.json().catch(function () {
        return { status: 'unavailable' };
      });
    })
    .then(function (body) {
      if (!body || body.status !== 'ok' || body.kind !== kind || !body.data) {
        unavailable(body && body.status === 'rate_limited' ? 'Muitos acessos em pouco tempo. Tente novamente em alguns minutos.' : null);
        return;
      }
      state.hidden = true;
      if (kind === 'post') renderPost(body.data);
      else if (kind === 'artist') renderArtist(body.data);
      else renderChallenge(body.data);
    })
    .catch(function () {
      unavailable('Não foi possível carregar agora. Verifique a conexão e tente novamente.');
    });
})();
