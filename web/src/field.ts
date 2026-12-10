// O campo de flores em SVG: um desenho por número de pétalas (no sprite, uma vez só) e
// um <use> por família. A cor da flor é a do texto (currentColor), então destacar ou
// devolver uma flor à multidão é só trocar a cor do grupo dela.
import { CELL, cellCenter, columnsFor, fieldHeight, flowerTraits, PETAL_COUNTS } from "./lib/flowers.ts";

const NS = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Pétala apontando para cima, do centro até `length`, com meia largura `width`. */
function petal(length: number, width: number): string {
  const l = length;
  const w = width;
  return `M0 0C${w} ${-l * 0.22} ${w * 0.95} ${-l * 0.72} 0 ${-l}C${-w * 0.95} ${-l * 0.72} ${-w} ${-l * 0.22} 0 0Z`;
}

/** As definições das flores, num SVG escondido que os campos usam por referência. */
export function flowerSprite(): SVGSVGElement {
  const root = svg("svg", { width: 0, height: 0, "aria-hidden": "true", focusable: "false", class: "sprite" });
  const defs = svg("defs");
  for (const n of PETAL_COUNTS) {
    const g = svg("g", { id: `flor-${n}` });
    const step = 360 / n;
    // Por fora, as sépalas finas e translúcidas; por dentro, dois anéis de pétalas brancas;
    // no meio, os estames, em pontos escuros sobre o branco.
    const outer = svg("g", { fill: "currentColor", "fill-opacity": 0.36 });
    const line = { stroke: "#161a2e", "stroke-opacity": 0.55, "stroke-width": 0.5, "stroke-linejoin": "round" };
    const inner = svg("g", { fill: "currentColor", ...line });
    const stamens = svg("g", { fill: "#161a2e", "fill-opacity": 0.45 });
    for (let i = 0; i < n; i++) {
      outer.appendChild(svg("path", { d: petal(19.5, 1.5), transform: `rotate(${(i + 0.5) * step})` }));
      inner.appendChild(svg("path", { d: petal(16, 3.1), transform: `rotate(${i * step})` }));
    }
    for (let i = 0; i < n; i++) inner.appendChild(svg("path", { d: petal(12, 2.7), transform: `rotate(${(i + 0.5) * step})` }));
    inner.appendChild(svg("circle", { r: 3.6 }));
    for (let i = 0; i < n; i++) {
      const a = (i * step * Math.PI) / 180;
      stamens.appendChild(svg("circle", { cx: (2.5 * Math.sin(a)).toFixed(2), cy: (-2.5 * Math.cos(a)).toFixed(2), r: 0.5 }));
    }
    stamens.appendChild(svg("circle", { r: 1 }));
    g.append(outer, inner, stamens);
    defs.appendChild(g);
  }
  root.appendChild(defs);
  return root;
}

export type FieldView = {
  el: SVGSVGElement;
  count: number;
  /** Marca a flor da credencial escolhida (só neste navegador). */
  setMine(index: number | undefined): void;
  /** A flor marcada volta para o meio das outras; com movimento reduzido, só troca de estado. */
  dissolveMine(reduced: boolean): Promise<void>;
  /** Contorna a flor que a pessoa está olhando (mouse, toque ou setas). */
  inspect(index: number | undefined): void;
};

export function buildField(leaves: bigint[], onInspect?: (index: number | undefined) => void): FieldView {
  const count = leaves.length;
  const columns = columnsFor(count);
  const el = svg("svg", {
    viewBox: `0 0 ${columns * CELL} ${fieldHeight(count, columns)}`,
    class: "flores",
    "aria-hidden": "true",
    focusable: "false",
  });
  const groups = leaves.map((c, i) => {
    const t = flowerTraits(c);
    const { x, y } = cellCenter(i, columns);
    const g = svg("g", { class: "fl", "data-i": i, style: `--jx:${t.jx};--jy:${t.jy}` });
    g.appendChild(svg("use", { href: `#flor-${t.petals}`, transform: `translate(${x} ${y}) rotate(${t.rotation}) scale(${t.scale})` }));
    el.appendChild(g);
    return { g, x, y };
  });

  const ring = (cls: string) => svg("circle", { class: cls, r: 19 });
  const inspectRing = ring("anel-olhar");
  let mine: number | undefined;
  let mineRing: SVGCircleElement | undefined;

  const place = (r: SVGCircleElement, index: number) => {
    const { g, x, y } = groups[index];
    r.setAttribute("cx", String(x));
    r.setAttribute("cy", String(y));
    g.appendChild(r);
  };

  if (onInspect) {
    el.addEventListener("pointerover", (e) => {
      const g = (e.target as Element).closest?.(".fl");
      if (g) onInspect(Number(g.getAttribute("data-i")));
    });
    // No toque, a flor tocada continua em leitura depois que o dedo sai.
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") onInspect(undefined);
    });
  }

  return {
    el,
    count,
    setMine(index) {
      if (mine !== undefined) groups[mine].g.classList.remove("minha", "voltando");
      mineRing?.remove();
      mine = index;
      if (index === undefined || !groups[index]) return;
      groups[index].g.classList.add("minha");
      mineRing = ring("anel-minha");
      place(mineRing, index);
    },
    dissolveMine(reduced) {
      if (mine === undefined) return Promise.resolve();
      const g = groups[mine].g;
      const done = () => {
        g.classList.remove("minha", "voltando");
        mineRing?.remove();
        mineRing = undefined;
        mine = undefined;
      };
      if (reduced) {
        done();
        return Promise.resolve();
      }
      g.classList.add("voltando");
      return new Promise((resolve) => {
        setTimeout(() => {
          done();
          resolve();
        }, 1600);
      });
    },
    inspect(index) {
      if (index === undefined || !groups[index]) inspectRing.remove();
      else place(inspectRing, index);
    },
  };
}
