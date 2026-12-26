'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { defaultSite } = require('../lib/defaults');
const render = require('../lib/render');
const { siteUrls } = require('../lib/indexnow');
const origin = 'https://www.taylordrew4u.com';
const graph = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];

test('shows are readable in the initial HTML and hidden dates remain private', () => {
  const site = defaultSite();
  site.shows = [
    { id: 'next', date: '2099-01-01', venue: 'Future Club', visible: true },
    { id: 'past', date: '2001-01-01', venue: 'Past Club', visible: true },
    { id: 'private', date: '2099-01-01', venue: 'Private Club', visible: false }
  ];
  const html = render.renderShows(site, { origin });
  assert.match(html, /Future Club/);
  assert.match(html, /Past Club/);
  assert.doesNotMatch(html, /Private Club/);
  assert.match(html, /rel="canonical" href="https:\/\/www.taylordrew4u.com\/shows"/);
  const events = graph(html).filter((node) => node['@type'] === 'Event');
  assert.equal(events.length, 1);
  assert.equal(events[0].organizer, undefined, 'performing does not imply organizing');
  assert.ok(siteUrls(origin).includes(`${origin}/shows`));
  assert.match(render.llmsTxt(site, origin), /\[Shows\]/);
});

test('absolute image URLs remain valid in structured data', () => {
  const site = defaultSite();
  site.home.photo = 'https://images.example.com/photo.jpg';
  site.about.photo = '/uploads/about.jpg';
  const images = graph(render.renderAbout(site, { origin })).filter((node) => node['@type'] === 'ImageObject');
  assert.equal(images[0].url, site.home.photo);
  assert.equal(images[1].url, `${origin}/uploads/about.jpg`);
});

test('profile links expose the destination while keeping the click counter available', () => {
  const site = defaultSite();
  site.links.items = [{ id: 'instagram', label: 'Instagram', url: 'https://instagram.com/taylordrew4u', visible: true }];
  assert.match(render.renderLinks(site, { origin }), /href="https:\/\/instagram.com\/taylordrew4u" data-tracked-link="\/go\/instagram"/);
  assert.match(render.renderShows(site, { origin }), /No upcoming dates are listed/);
});

test('the original homepage sends visitors to shows and identifies the comedian in HTML and text', () => {
  const site = defaultSite();
  site.seo.title = 'Taylor Drew — NYC Stand-Up Comedian, Comedy Store & The Stand';
  site.home.subhead = 'New York City. Comedy Store, New York Comedy Club, The Stand.';
  site.home.primaryCta = { label: 'Shows', href: '/links', visible: true };
  site.seo.googleVerification = 'test-verification';
  const before = JSON.stringify(site);
  const html = render.renderHome(site, { origin });
  assert.match(html, /<title>Taylor Drew \| NYC Stand-Up Comedian \| Official Site<\/title>/);
  assert.match(html, /Taylor <br>Drew/);
  assert.match(html, /href="\/shows">Shows</);
  assert.match(html, /name="google-site-verification" content="test-verification"/);
  assert.match(html, /Taylor Drew is a New York City stand-up comedian/);
  assert.match(render.llmsFullTxt(site, origin), /Taylor Drew is a New York City stand-up comedian/);
  assert.equal(JSON.stringify(site), before);
  site.seo.title = 'New custom title';
  site.home.primaryCta.href = '/about';
  assert.match(render.renderHome(site, { origin }), /<title>New custom title<\/title>/);
  assert.match(render.renderHome(site, { origin }), /href="\/about">Shows</);
});

test('clips have a working fallback only for a public profile', () => {
  const site = defaultSite();
  const out = () => render.renderReels(site, { origin, error: true });
  site.links.items = [{ url: 'https://instagram.com/taylordrew4u/', visible: true, label: 'Instagram' }];
  assert.match(out(), /href="https:\/\/www.instagram.com\/taylordrew4u\/reels\/"/);
  assert.match(render.llmsTxt(site, origin), /taylordrew4u\.com\/reels\)/);
  site.links.items[0].visible = false;
  assert.doesNotMatch(out(), /taylordrew4u\/reels/);
  site.links.items[0] = { url: 'https://www.instagram.com/p/something/', visible: true, label: 'Clip' };
  assert.doesNotMatch(out(), /instagram\.com\/p\/reels/);
});

test('gallery metadata follows the image and preserves custom text', () => {
  const site = defaultSite();
  site.photos = { items: [{ photo: '/uploads/facetune-11-09-2026-02-57-16-7018674b.jpg', visible: true }] };
  assert.match(render.renderPhotos(site, { origin }), /Black-and-white portrait of Taylor Drew/);
  site.photos.items[0].photoAlt = 'Portrait by the photographer';
  assert.match(render.renderPhotos(site, { origin }), /og:image:alt" content="Portrait by the photographer"/);
  site.photos.items[0].photo = '/uploads/new.jpg';
  site.photos.items[0].photoAlt = '';
  assert.doesNotMatch(render.renderPhotos(site, { origin }), /Black-and-white portrait/);
});

test('publication date follows saved edits after the template revision', () => {
  const site = defaultSite();
  site.meta = { updatedAt: '2026-11-30T00:00:00Z' };
  assert.equal(render.pageUpdated(site), '2026-12-26');
  site.meta.updatedAt = '2027-01-10T15:00:00Z';
  assert.equal(render.pageUpdated(site), site.meta.updatedAt);
  const page = graph(render.renderContact(site, { origin })).find(n => n['@type'] === 'ContactPage');
  assert.equal(page.dateModified, site.meta.updatedAt);
  assert.equal(page.about['@id'], origin + '/#person');
});
