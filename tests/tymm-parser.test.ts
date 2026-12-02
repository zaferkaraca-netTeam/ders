import { describe, expect, it } from "vitest";
import { parseOutcomes, parseUnit } from "@/scripts/tymm-fetch";

const meta = {
  courseName: "Matematik Dersi",
  courseSlug: "matematik-dersi",
  abbreviation: "MAT",
  classNumber: "1",
  themeOrder: 1,
  themeId: "45",
};

function outcomeHtml(...paragraphs: string[]) {
  return paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("");
}

describe("TYMM kazanım/süreç bileşeni ayrıştırıcısı", () => {
  it("a), a., a-, (a) ve tek harf + boşluk biçimlerini kabul eder; eksik harfi tahmin eder", () => {
    const html = outcomeHtml(
      "<strong>MAT.1.1.1.</strong> Kazanım metni",
      "a) birinci bileşen",
      "b. ikinci bileşen",
      "c- üçüncü bileşen",
      "(ç) dördüncü bileşen",
      "d Beşinci bileşen",
      ") Altıncı bileşen",
    );
    const outcomes = parseOutcomes(html, [], "Tema", meta);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].processComponents.map((component) => component.letter)).toEqual(["a", "b", "c", "ç", "d", "e"]);
    expect(outcomes[0].processComponents[5].inferred).toBe(true);
  });

  it("tek paragraftaki kazanım + a)/b) bileşenlerini ayırır", () => {
    const html = outcomeHtml("MAT.1.1.2. Kazanım metni a) birinci b) ikinci");
    const outcomes = parseOutcomes(html, [], "Tema", meta);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].code).toBe("MAT.1.1.2");
    expect(outcomes[0].description).toBe("Kazanım metni");
    expect(outcomes[0].processComponents).toHaveLength(2);
  });

  it("kodsuz kazanımı sentetik kod ve SHA-1 externalKey ile üretir", () => {
    const html = outcomeHtml("Öğrenciler problemi çözebilme", "a) problemi yapılandırır");
    const outcomes = parseOutcomes(html, [], "Tema", meta);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].code).toBe("MAT.1.1.X1");
    expect(outcomes[0].codeGenerated).toBe(true);
    expect(outcomes[0].externalKey).toMatch(/^matematik-dersi:1:45:[a-f0-9]{40}$/);
  });

  it("aynı ünitede aynı kod+metin kaynağını tekilleştirir", () => {
    const html = `<h1 class="unite-detail__title">Tema</h1>
      <div class="row"><div class="col-md-3 p-2 title">Öğrenme Çıktıları ve Süreç Bileşenleri</div>
      <div class="col-md-9 p-2 content"><p>MAT.1.1.1. Aynı kazanım</p><p>MAT.1.1.1. Aynı kazanım</p></div></div>`;
    const unit = parseUnit(html, "https://tymm.meb.gov.tr/test/unite/1", [], meta);
    expect(unit.outcomes).toHaveLength(1);
    expect(unit.sourceDuplicates).toBe(1);
  });

  it("öğrenme çıktısı bölümü olmayan plan sayfasını işaretler", () => {
    const html = `<h1 class="unite-detail__title">36-48 Ay Planı</h1>
      <div class="row"><div class="col-md-3 p-2 title">Ders Saati</div><div class="col-md-9 p-2 content">10</div></div>`;
    const unit = parseUnit(html, "https://tymm.meb.gov.tr/test/unite/2", [], meta);
    expect(unit.noOutcomeSection).toBe(true);
    expect(unit.outcomes).toHaveLength(0);
  });
});
