const RULE = "https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I0";

/** What a person does with the page. Illinois has its own rules, and other states have theirs. */
export function Steps({ illinois }: { illinois: boolean }) {
  return illinois ? (
    <ol className="steps">
      <li><h3>Ask for a hearing</h3>
        <p>When a hospital applies to close, the state board posts a notice on its website. Find the hospital in the <a href="https://hfsrb.illinois.gov/project/project-search.html">project search</a> and open its Completeness Letter, which has the notice in it. The same notice can also be under <a href="https://hfsrb.illinois.gov/rules/public-hearing-notices.html">Public Hearing Notices</a>, <a href="https://hfsrb.illinois.gov/events.html">Events Calendar</a> or <a href="https://hfsrb.illinois.gov/announcements.html">Announcements</a>. From January 1, 2027, it also goes up at your local government's office and on its website, <a href="https://www.ilga.gov/Documents/legislation/ilcs/documents/002039600K8.7.htm">instead of in a newspaper</a>.</p>
        <p><a href={`${RULE}9300R.html`}>One written request from one person</a> is enough for a hearing, and you can ask as soon as the hospital applies. Send it on paper to the address below, so that it arrives by <a href={`${RULE}9200R.html`}>the date in the notice</a>. You may have only about two weeks.</p></li>
      <li><h3>Send the page</h3>
        <p>Print it, sign it, and add your name and address. Use an overnight courier or hand it in, because <a href={`${RULE}9500R.html`}>email and fax are not accepted</a>. It has to arrive at least 20 days before the board meets.</p>
        <address>Health Facilities and Services Review Board<br />525 W. Jefferson St., Second Floor<br />Springfield, IL 62761</address>
        <p>Send copies to <a href="https://www.ilga.gov/Members/FindMyLegislator">your state senator and representative</a>.</p></li>
      <li><h3>Say it out loud</h3>
        <p>The date and place are <a href="https://www.ilga.gov/Documents/legislation/ilcs/documents/002039600K6.2.htm">posted at least 10 business days before</a>, in a separate notice in the same places. Bring two printed copies. The <a href={`${RULE}9400R.html`}>hearing officer decides</a> how long each person can speak. At MetroSouth's hearing it was three minutes.</p></li>
    </ol>
  ) : (
    <ol className="steps">
      <li><h3>Find out who decides</h3><p>Ask your state health department if a hospital needs approval to close, and if the public can ask for a hearing. Each state has its own rules.</p></li>
      <li><h3>Send the page</h3><p>Print it, sign it, and send it to whoever decides. Send copies to your mayor and your state lawmakers.</p></li>
      <li><h3>Say it out loud</h3><p>Bring printed copies. Ask how long each person can speak, and practice with a timer.</p></li>
    </ol>
  );
}
