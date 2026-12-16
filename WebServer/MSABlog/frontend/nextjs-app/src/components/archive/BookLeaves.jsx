const PAGE_COPIES = [
  ["Hora quieta est,", "et pagina servat", "quod dies iam", "oblitus est."],
  ["Verba manent,", "charta tacet.", "Lege lente,", "nam atramentum", "adhuc siccat."],
  ["Inter spatium", "et tempus,", "liber personalis.", "Haec pagina", "reliquum tenet."],
  ["Nomen, dies,", "et caelum", "illius horae.", "Liber meminit", "plus quam margo."],
  ["Verte molliter.", "Sententia", "adhuc madet.", "Altera linea", "lente sequitur."],
  ["Ex armario", "in lucem.", "Haec verba hic", "exspectabant,", "patientia chartae."],
  ["Atramentum", "paululum ad", "marginem tendit.", "Linea tamen", "ad finem ducit."],
  ["Inter paginam", "et alteram", "cogitatio", "consedit.", "Ibi mane."],
  ["Lux vespertina", "manum molliorem", "servavit.", "Scriptum suum", "tempus exspectat."],
  ["Parva memoria,", "atramento posita.", "Nihil clamosum:", "tantum verba", "quae manserunt."],
  ["Somnium breve,", "nox longa.", "Pagina lucet", "luce parva", "et fideli."],
  ["Stellae tacent,", "sed liber loquitur.", "Audi lente,", "deinde revertere."],
];

export function pickPageCopies(count = 4) {
  const bag = [...PAGE_COPIES];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag.slice(0, count);
}

function PageText({ lines }) {
  return (
    <p className="archive-turn__writing">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </p>
  );
}

export function BookLeaves({ copies }) {
  const [back, first, second, third] = copies;
  return (
    <>
      <div className="archive-turn__back"><PageText lines={back} /></div>
      <div className="archive-turn__leaf archive-turn__leaf--3"><PageText lines={third} /></div>
      <div className="archive-turn__leaf archive-turn__leaf--2"><PageText lines={second} /></div>
      <div className="archive-turn__leaf archive-turn__leaf--1"><PageText lines={first} /></div>
    </>
  );
}
