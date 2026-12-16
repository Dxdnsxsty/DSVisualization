import { useTranslate } from '../i18n';
import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { algorithms, getAlgorithm } from '../algorithms/registry';
import { directory, filters, readList, saveList, topics } from '../engine/directory';
import { validateLessonProgress } from '../engine/learning-progress';
import { readStudyData, subscribeStudy } from '../engine/study-storage';
import { algorithmReplayPath, navigate } from '../engine/router';
import { StudyBackup } from '../components/StudyBackup';
import { TopicArt } from '../components/TopicArt';

const mapMemory = { view: '', query: '', y: 0 };
export function returnToMap() {
  navigate(mapMemory.view ? 'map?view=' + encodeURIComponent(mapMemory.view) : 'map');
}

const lessonSnapshot = () => JSON.stringify(readStudyData().lastLesson);
const modes = [['', '全部分类'], ['all', '全部展开'], ['chapters', '教材章节']] as const;

export function MapPage({ view = '' }: { view?: string }) {
  const t = useTranslate();
  const savedLesson = useSyncExternalStore(subscribeStudy, lessonSnapshot);
  const lesson = useMemo(() => validateLessonProgress(JSON.parse(savedLesson)), [savedLesson]);
  const [query, setQuery] = useState(() => view === mapMemory.view ? mapMemory.query : '');
  useLayoutEffect(() => {
    if (view !== mapMemory.view) {
      mapMemory.view = view;
      mapMemory.y = 0;
      setQuery('');
    }
    window.scrollTo(0, mapMemory.y);
    const save = () => { mapMemory.y = window.scrollY; };
    window.addEventListener('scroll', save);
    return () => window.removeEventListener('scroll', save);
  }, [view]);
  useLayoutEffect(() => { mapMemory.query = query; }, [query]);
  const [manage, setManage] = useState(false);
  const [favorites, setFavorites] = useState(() => readList('favorites'));
  const [recent] = useState(() => readList('recent'));
  const searching = !!query.trim();
  const chapters = !searching && view === 'chapters';
  const active = topics.find(topic => topic.id === view);
  const filter = filters.find(([id]) => id === view);
  const overview = !searching && !active && !filter && view !== 'all' && view !== 'chapters';
  const groups = overview ? [] : directory(query, t, searching ? '' : view)
    .filter(topic => searching || !active || active.id === topic.id);
  const count = groups.flatMap(g => g.families).reduce((n, f) => n + f.items.length, 0);

  function browse(next: string) {
    setQuery('');
    navigate(next ? 'map?view=' + next : 'map');
    window.scrollTo(0, 0);
  }

  function star(slug: string) {
    const saved = favorites.includes(slug);
    const label = t(saved ? '取消收藏' : '收藏') + ' · ' + t(getAlgorithm(slug)!.title);
    return <button className="star" aria-pressed={saved} aria-label={label} title={label} onClick={() => {
      const next = saved ? favorites.filter(s => s !== slug) : [slug, ...favorites];
      saveList('favorites', next);
      setFavorites(next);
    }}>{saved ? '★' : '☆'}</button>;
  }

  function shortcuts(title: string, slugs: string[]) {
    if (!slugs.length) return null;
    return <section className="shortcuts">
      <h2>{t(title)}</h2>
      {slugs.map(slug => <div key={slug}>
        <button onClick={() => navigate('algo/' + slug)}>{t(getAlgorithm(slug)!.title)}</button>{star(slug)}
      </div>)}
    </section>;
  }

  return (
    <main className="page map-page">
      <div className="map-header">
        <div className="page-intro"><h1>{t("算法地图")}</h1></div>
        <div className="map-search">
          <label htmlFor="map-search">{t("搜索算法")}</label>
          <input id="map-search" type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder={t("搜索结构、算法、缩写或章节")} />
        </div>
      </div>
      {overview && <>
        {shortcuts('我的收藏', favorites)}
        {shortcuts('最近访问', recent.filter(s => !favorites.includes(s)))}
      </>}
      <div className="map-modes">
        {modes.map(([id, label]) => <button key={id} aria-pressed={!searching && (id ? view === id : overview)}
          onClick={() => browse(id)}>{t(label)}</button>)}
        {searching && <span className="muted" role="status">{t(count ? `找到 ${count} 个算法` : '未找到匹配的算法')}</span>}
        {!active && !searching && <select aria-label={t("筛选类型")} value={filter?.[0] ?? ''} onChange={e => browse(e.target.value)}>
          <option value="">{t("所有类型")}</option>
          {filters.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
        </select>}
        {active && !searching && <select aria-label={t("切换分类")} value={view} onChange={e => browse(e.target.value)}>
          {topics.map(topic => <option key={topic.id} value={topic.id}>{t(topic.title)}</option>)}
        </select>}
      </div>
      {overview && <div className="topic-grid">
        {topics.map(topic => <button className="topic-card" key={topic.id} onClick={() => browse(topic.id)}>
          <TopicArt id={topic.id} />
          <strong>{t(topic.title)}</strong>
          <span>{topic.families.flatMap(f => f.items).length} {t("个演示")}　→</span>
        </button>)}
      </div>}
      {groups.map(topic => {
        const items = topic.families.flatMap(f => f.items);
        const grouped = !searching && active && topic.families.some(f => f.items.length > 1);
        const operation = (a: typeof items[number]) => (
          <div key={a.slug} className={grouped ? 'map-operation' : 'map-operation algo-card'}>
            <button aria-label={t(a.title)} title={t(a.title) + ' · ' + t(a.summary)} onClick={() => navigate('algo/' + a.slug)}>
              <span className="card-title">{t(a.title)}</span>
              {chapters && <span className="card-summary">{t(a.summary)}</span>}
              <span className="card-meta">
                <span>{t(a.complexity.time)}</span>
                <span className={a.difficulty === '入门' ? 'level basic' : 'level'}>{t(a.difficulty)}</span>
              </span>
            </button>
            {star(a.slug)}
          </div>
        );
        return <section className="map-section" key={topic.id}>
          <h2>{!chapters && <TopicArt id={topic.id} />}{t(topic.title)}<span className="map-count">{items.length}</span></h2>
          {grouped
            ? topic.families.map(f => <article className="family-row algo-card" key={f.items[0].slug}>
                <h3>{t(f.title)}</h3>
                <div className="card-grid">{f.items.map(operation)}</div>
              </article>)
            : <div className={chapters ? 'card-grid chapter-grid' : 'card-grid'}>{items.map(operation)}</div>}
        </section>;
      })}
      {overview && (
        <section className={lesson ? "panel resume-lesson" : "records-only"} aria-label={t(lesson ? "上次学习" : "记录管理")}>
          {lesson && <div className="resume-title">
            <span className="muted">{t(`上次学习 · 第 ${lesson.step + 1} 步`)}</span>
            <h2>{t(lesson.title)}</h2>
          </div>}
          <button type="button" className="records-toggle" aria-expanded={manage} aria-controls="backup-actions" onClick={() => setManage(!manage)}>
            {t("记录管理")}
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 6l5 5 5-5" /></svg>
          </button>
          {lesson && <button type="button" className="primary" onClick={() => navigate(algorithmReplayPath(lesson.slug, lesson))}>{t("继续上次学习")}</button>}
          <div id="backup-actions" hidden={!manage}><StudyBackup /></div>
        </section>
      )}
      {overview && document.getElementById('root')?.hasAttribute('data-site') &&
        <details className="site-index">
          <summary>{t('算法索引')}</summary>
          <div>{algorithms.map(a => <a key={a.slug} href={document.getElementById('root')!.dataset.site + 'algo/' + a.slug + '/'}>{t(a.title)}</a>)}</div>
        </details>}
    </main>
  );
}

export function NotFound({ slug }: { slug: string }) {
  const t = useTranslate();
  return (
    <div className="page">
      <div className="page-intro"><h1>{t("没有找到这个算法")}</h1><p><code>{t(slug)}</code></p></div>
      <button className="primary" onClick={() => navigate('map')}>{t("去算法地图")}</button>
    </div>
  );
}
