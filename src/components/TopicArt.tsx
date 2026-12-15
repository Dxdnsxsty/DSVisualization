const illustrations: Record<string, React.ReactNode> = {
  linear: <>{[4, 39, 74].map(x => <rect key={x} x={x} y="17" width="22" height="20" rx="4" />)}
    <path d="M26 27h12m-5-4 5 4-5 4m28-4h12m-5-4 5 4-5 4" /></>,
  stack: <><path d="M9 7v37h32V7M15 34h20M15 24h20M15 14h20M53 17h42M53 37h42M61 27h25m-6-5 6 5-6 5"/></>,
  trees: <><path d="M50 8 25 27 10 45M25 27l15 18M50 8l25 19 15 18M75 27 60 45"/>
    {[[50,8],[25,27],[75,27],[10,45],[40,45],[60,45],[90,45]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="5"/>)}</>,
  graphs: <><path d="M10 30 39 8 65 43 90 15 39 8 33 46 10 30 65 43"/>
    {[[10,30],[39,8],[33,46],[65,43],[90,15]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="6"/>)}</>,
  search: <><path d="M12 10h36M12 25h25M12 40h36M73 35l15 12"/><circle cx="63" cy="24" r="15"/></>,
  sort: <>{[12,29,20,42,33,49].map((h,i) => <rect key={i} x={9+i*14} y={52-h} width="9" height={h} rx="2"/>)}</>,
  strings: <><path d="M6 9h88v16H6zM28 25V9m22 16V9m22 16V9M28 32h44v15H28zM50 32v15M8 40h12m-4-4 4 4-4 4"/></>,
  matrix: <>{Array.from({ length: 12 }, (_,i) => <rect key={i} x={17+i%4*18} y={4+Math.floor(i/4)*17} width="13" height="12" rx="2" fill={i%5 === 0 ? 'currentColor' : undefined}/>)}</>,
};

export function TopicArt({ id }: { id: string }) {
  return <svg className="topic-art" aria-hidden="true" viewBox="0 0 100 56" fill="var(--accent-soft)" stroke="currentColor"
    strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">{illustrations[id]}</svg>;
}
