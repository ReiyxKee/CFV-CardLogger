import test from "node:test";
import assert from "node:assert/strict";
import { parseCardPage } from "../src/services/cardScraper.js";

const fixture = `
<div class="system-box">
  <h3 class="style-h3">[VGE-DZ-BT11] Cardfight!! Vanguard Booster Pack 11: Symphony of Might & Bloom</h3>
  <div class="cardlist_detail">
    <div class="image">
      <div class="main">
        <img src="/wordpress/wp-content/images/cardlist/dzbt11/dzbt11_SEC04.png" alt="Aurora Battle Princess, Seraph Clearlight" />
      </div>
    </div>
    <div class="data">
      <div class="name"><span class="face">Aurora Battle Princess, Seraph Clearlight</span></div>
      <div class="text-list">
        <div class="type">Normal Unit</div>
        <div class="nation">Brandt Gate</div>
        <div class="race">Human</div>
        <div class="grade">Grade 3</div>
        <div class="power">Power 13000</div>
        <div class="critical">Critical 1</div>
        <div class="shield">Shield </div>
        <div class="skill">Twin Drive!!, Persona Ride</div>
      </div>
      <div class="effect">Line 1<br>Line 2</div>
      <div class="text-list">
        <div class="rarity">SEC</div>
      </div>
    </div>
  </div>
  <div class="cardlist_contain">
    <table>
      <tbody>
        <tr>
          <td>12-19-2025</td>
          <td>[VGE-DZ-BT11] Cardfight!! Vanguard Booster Pack 11: Symphony of Might & Bloom</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
<div class="site-footer">Footer noise here</div>
`;

test("parseCardPage extracts only the card detail block", () => {
  const result = parseCardPage(
    fixture,
    "en",
    "https://en.cf-vanguard.com/cardlist/?cardno=DZ-BT11/SEC04EN",
  );

  assert.deepEqual(result, {
    name: "Aurora Battle Princess, Seraph Clearlight",
    skillText: "Line 1 Line 2",
    cardType: "Normal Unit",
    grade: "Grade 3",
    power: "Power 13000",
    shield: "Shield",
    nation: "Brandt Gate",
    race: "Human",
    boosterName: "[VGE-DZ-BT11] Cardfight!! Vanguard Booster Pack 11: Symphony of Might & Bloom",
    imageUrl:
      "https://en.cf-vanguard.com/wordpress/wp-content/images/cardlist/dzbt11/dzbt11_SEC04.png",
    sourceImageUrl:
      "https://en.cf-vanguard.com/wordpress/wp-content/images/cardlist/dzbt11/dzbt11_SEC04.png",
    sourceLocale: "en",
  });
});
