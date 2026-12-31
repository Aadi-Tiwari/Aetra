const RULE = "https://ilga.gov/ftp/JCAR/AdminCode/077/077011300I0";

/** What a person does with the page. Illinois has its own rules, and other states have theirs. */
export function Steps({ illinois }: { illinois: boolean }) {
  return illinois ? (
    <ol className="steps">
      <li><h3>Ask for a hearing</h3>
        <p>When a hospital applies to close, the state posts a notice on <a href="https://hfsrb.illinois.gov/announcements.html">its announcements page</a>. Anyone can ask for a hearing in writing. The notice gives the deadline, which is <a href={`${RULE}9200R.html`}>at least 15 days</a> after it is posted.</p></li>
      <li><h3>Send the page</h3>
        <p>Print it, sign it, and add your name and address. Use an overnight courier or hand it in, because <a href={`${RULE}9500R.html`}>email and fax are not accepted</a>. It has to arrive at least 20 days before the board meets.</p>
        <address>Health Facilities and Services Review Board<br />525 W. Jefferson St., Second Floor<br />Springfield, IL 62761</address>
        <p>Send copies to <a href="https://www.ilga.gov/Members/FindMyLegislator">your state senator and representative</a>.</p></li>
      <li><h3>Say it out loud</h3>
        <p>Bring two printed copies. The <a href={`${RULE}9400R.html`}>hearing officer decides</a> how long each person can speak. At MetroSouth's hearing it was three minutes.</p></li>
    </ol>
  ) : (
    <ol className="steps">
      <li><h3>Find out who decides</h3><p>Ask your state health department if a hospital needs approval to close, and if the public can ask for a hearing. Each state has its own rules.</p></li>
      <li><h3>Send the page</h3><p>Print it, sign it, and send it to whoever decides. Send copies to your mayor and your state lawmakers.</p></li>
      <li><h3>Say it out loud</h3><p>Bring printed copies. Ask how long each person can speak, and practice with a timer.</p></li>
    </ol>
  );
}
