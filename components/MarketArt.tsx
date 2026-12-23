import { useMascot } from "./useMascot";

export function MarketArt() {
  const ref = useMascot();
  return (
    <button
      ref={ref}
      type="button"
      className="market-art"
      aria-label="แตะให้ถุงอิ่มดีกระโดด"
    >
      <svg
        aria-hidden="true"
        className="size-full overflow-visible"
        viewBox="0 0 205 172"
        preserveAspectRatio="xMidYMax meet"
        fill="none"
      >
        <circle cx="116" cy="99" r="77" fill="#14a580" />
        <path d="M0 172Q61 102 124 124T230 88V180H0" fill="#4ab884" />
        <path d="M42 177Q126 105 220 141V180" fill="#90d679" />
        <path
          d="M20 64q17 6 25 25Q22 86 20 64M177 92q2-25 25-27-5 21-25 27"
          fill="#bde676"
        />
        <g className="twinkle" fill="#ffe68b">
          <path d="M38 18q1 12 11 13-10 2-11 14-2-12-12-14 10-2 12-13M170 13q2 14 13 15-11 2-13 15-2-13-13-15 11-1 13-15M17 98q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9" />
          <circle cx="146" cy="12" r="3" />
          <circle cx="185" cy="49" r="3" />
        </g>
        <ellipse
          className="bag-shadow"
          cx="111"
          cy="155"
          rx="54"
          ry="7"
          fill="#065845"
          opacity=".32"
        />
        <g className="mascot">
          <g transform="translate(10.8 15.2) scale(.9)">
            <g transform="rotate(7 108 100)">
              <g
                stroke="#183f30"
                strokeWidth="3.1"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path
                  d="M89 91Q57 44 80 42Q90 40 97 56Q80 17 100 19Q112 19 115 42Q117 18 131 25Q144 34 119 78"
                  fill="#a9d94f"
                />
                <path d="M102 36l9 37" />
                <g className="bread">
                  <g transform="rotate(-31 66 62)">
                    <rect
                      x="48"
                      y="13"
                      width="34"
                      height="91"
                      rx="17"
                      fill="#ffac43"
                    />
                    <path
                      d="M52 34l17-6M52 49l17-6M52 64l17-6"
                      stroke="#ffe6a1"
                      strokeWidth="6"
                    />
                  </g>
                </g>
                <g className="leaves">
                  <path
                    d="M119 75q-22-23-3-28 7-3 13 7 5-34 25-23 11 6-3 24 23-12 23 7-3 23-55 13"
                    fill="#48c177"
                  />
                  <path d="M149 46l-18 29m2-10 19-1" />
                </g>
                <circle cx="98" cy="66" r="22" fill="#ff7652" />
                <path
                  d="M97 50l-13-4 10-1 3-10 5 10 10-1-7 7-6 5z"
                  fill="#238859"
                />
                <path
                  className="arm-left"
                  d="M58 103Q29 99 34 81"
                  strokeWidth="6"
                />
                <path
                  className="arm-right"
                  d="M150 106q22 1 29-19"
                  strokeWidth="6"
                />
                <path
                  d="M46 68l10 5 11-6 10 6 11-6 11 6 11-6 10 6 11-6 9 6 12-6 13 5-13 68-22 5H65q-6 0-7-7z"
                  fill="#ffda8a"
                />
                <path d="M140 73l-10 72 22-5 13-68-13-5z" fill="#ef974d" />
                <path d="M153 75l-10 53-13 17m13-17 9 12" strokeWidth="2" />
                <path d="M85 111q9 11 19-1" strokeWidth="4" />
              </g>
              <g className="eyes" fill="#173c31">
                <ellipse cx="77" cy="99" rx="4" ry="6" />
                <ellipse cx="111" cy="99" rx="4" ry="6" />
              </g>
              <g fill="#ff906f">
                <ellipse cx="69" cy="108" rx="6" ry="4" />
                <ellipse cx="119" cy="108" rx="6" ry="4" />
              </g>
              <path
                d="M91 136q-11-1-11-10 11-1 11 10m1 0q0-13 13-14 0 12-13 14"
                fill="#068264"
              />
            </g>
          </g>
        </g>
      </svg>
    </button>
  );
}
