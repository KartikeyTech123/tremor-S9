import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import { SITE } from '../config.js';

// Terms and Conditions. Have the college review it before launch,
// and update SITE.legalUpdated in config.js whenever you change it.
export default function Terms() {
  const mail = <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>;
  return (
    <PageShell className="legal">
      <section className="page-hero">
        <p className="eyebrow fade-up">{SITE.festName} {SITE.edition} · ECLIPSE</p>
        <h1 className="chrome-text fade-up">Terms &amp; Conditions</h1>
        <p className="muted">Last updated: {SITE.legalUpdated}</p>
      </section>

      <article className="glass legal-body">
        <p>
          Please read these Terms and Conditions before creating an account, uploading a document, or registering for an
          event through the TREMOR website. By using the website or its services, you agree to these terms. If you do not
          agree, do not use the website or register through it.
        </p>

        <h2>1. About TREMOR and the website</h2>
        <p>
          TREMOR is an annual conclave fest run by the Integrated Professional Degree Department of Smt. P. D.
          Hinduja Trust’s K. P. B. Hinduja College of Commerce. Team Tremor administers the TREMOR website, which provides
          festival information, event rules, registration facilities, sponsorship enquiry information, and contact
          details. References in these terms to the “Organising Committee” mean the committee responsible for planning and
          conducting TREMOR and its events.
        </p>

        <h2>2. Eligibility and information you provide</h2>
        <ul>
          <li>You may register if you are a student of a college eligible for the relevant event or an invited participant, subject to that event’s specific rules.</li>
          <li>There is no minimum age requirement stated in these terms. Any event-specific eligibility or participation requirements will be published with that event.</li>
          <li>You must provide complete, accurate, and current information and update it if it changes. Providing false information, or using another person’s identity document, may result in refusal or cancellation of verification, registration, or participation.</li>
        </ul>

        <h2>3. Your account</h2>
        <ul>
          <li>You may create an account using an email address and password.</li>
          <li>You are responsible for keeping your sign-in credentials secure and for activity carried out through your account. Notify Team Tremor promptly if you believe that someone else has accessed or is using your account.</li>
          <li>The Organising Committee may suspend or delete an account that breaches these terms or has been inactive for 12 months.</li>
        </ul>

        <h2>4. Student verification and identity documents</h2>
        <ul>
          <li>After completing your profile, you may be asked to upload a document that verifies your student status. Accepted documents may include a college identity card, a masked Aadhaar card showing only the last four digits, or another government-issued photo identity document accepted by the Organising Committee.</li>
          <li>Do not upload another person’s document or a document that has been altered. Aadhaar must be masked before upload: the first eight digits must not be visible.</li>
          <li>The PR Team reviews submitted verification documents. It may ask you to provide a replacement or additional document, or decline verification. A registration requiring verification will not be confirmed until the review is complete.</li>
          <li>Identity documents are stored in a private folder and are not displayed on the public website. The PR Team may delete an identity document at any time. Identity documents are deleted when your account is deleted.</li>
        </ul>

        <h2>5. Event registration</h2>
        <ul>
          <li>Registration is available only while the relevant event is marked “Open for registration.” Submitting a registration does not guarantee a place; your place is confirmed only after any required verification and event-specific steps are completed.</li>
          <li>Each event may have its own eligibility requirements, rules, deadlines, and instructions. You must follow the rules in effect for the event, including updates published on the <Link to="/events">Events</Link> page.</li>
          <li>The Organising Committee may change or cancel an event, including its schedule or venue, and may remove a participant for violating event rules, unsafe or disrespectful conduct, or providing false information.</li>
        </ul>

        <h2>6. Acceptable use of the website</h2>
        <p>You must not:</p>
        <ul>
          <li>use the website for an unlawful purpose;</li>
          <li>attempt to access another person’s account or data, or any staff or administrative dashboard without authorisation;</li>
          <li>upload malware, viruses, or content that is offensive, hateful, defamatory, sexually explicit, or infringes another person’s rights;</li>
          <li>send spam or use automated tools to scrape, overload, or disrupt the website;</li>
          <li>test, bypass, or interfere with website security features without authorisation; or</li>
          <li>misrepresent yourself as Team Tremor, a member of the Organising Committee, a college, or a sponsor.</li>
        </ul>
        <p>
          The Organising Committee may remove content, restrict or block access, and report suspected illegal activity to
          the appropriate authorities.
        </p>

        <h2>7. Contact messages and sponsorship enquiries</h2>
        <ul>
          <li>Messages submitted through the website will be directed to the appropriate member or function of the Organising Committee based on the subject of the enquiry.</li>
          <li>Sending an enquiry does not create a contract or commitment by Team Tremor, the Organising Committee, or the College.</li>
          <li>A sponsorship arrangement is confirmed only when the parties have signed a written agreement.</li>
        </ul>

        <h2>8. Availability and changes to the website or these terms</h2>
        <ul>
          <li>The website is provided on an effort basis. Team Tremor does not guarantee uninterrupted availability or that the website will always be error-free.</li>
          <li>The Organising Committee may change, pause, or discontinue any part of the website, with or without notice.</li>
          <li>These terms may be updated from time to time. The updated terms will apply when posted. If you continue using the website after an update, you accept the updated terms.</li>
        </ul>

        <h2>9. Limitation of liability</h2>
        <p>
          To the fullest extent permitted by applicable law, the website and its content are provided “as is” and without
          warranties. The Organising Committee is not liable for indirect or consequential loss, or for loss caused by
          third parties, network failures, or events outside its reasonable control. Nothing in these terms excludes or
          limits liability that cannot lawfully be excluded or limited, including liability for death or personal injury
          caused by negligence.
        </p>

        <h2>10. Events outside reasonable control</h2>
        <p>
          The Organising Committee is not responsible for delay or failure to perform an obligation where it is caused by
          circumstances outside its reasonable control. These may include natural disasters, government orders, strikes,
          power or internet failures, or public health restrictions.
        </p>

        <h2>11. Prohibited items</h2>
        <p>
          The following items are prohibited inside festival premises. Security staff may conduct checks at entry and
          during the event.
        </p>
        <ul>
          <li>Alcohol and other intoxicating substances.</li>
          <li>Glass bottles.</li>
          <li>Fuel, flammable liquids, and other hazardous substances.</li>
          <li>E-cigarettes and vapes.</li>
          <li>Cigarettes, lighters, matchboxes, and candles.</li>
          <li>Drugs, drug-related items, pipes, and smoking paper.</li>
          <li>Sanitisers, perfumes, deodorants, and other aerosol products where security staff do not permit them.</li>
          <li>Sharp or pointed objects, including knives, blades, penknives, Swiss knives, scissors, nail cutters, metal forks, and unpacked mirrors.</li>
          <li>Smart glasses, including Meta Glasses, and any wearable device capable of taking photographs or recording video or audio.</li>
          <li>Any other item that the Organising Committee or security staff reasonably considers dangerous, disruptive, or unsuitable for the festival premises.</li>
        </ul>
        <p>
          <b>Recording devices:</b> smart glasses and other recording devices may be confiscated during security checks.
          The Organising Committee and venue authorities are not responsible for prohibited items confiscated during
          security checks. Please do not bring prohibited items to the venue.
        </p>

        <h2>12. Contact</h2>
        <p>
          For questions about these terms, <Link to="/contact">contact us</Link> or email the Organising Committee at {mail}.
          You may also contact the Grievance Officer identified in the <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </article>
    </PageShell>
  );
}
