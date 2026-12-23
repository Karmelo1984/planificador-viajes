/** Plantilla A4, aislada de los estilos de la aplicación. */
export const style = `
@page {
  size: A4;
  margin: 0;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  color: #1b3034;
  font:
    10.5pt/1.45 Viaje,
    sans-serif;
  -webkit-print-color-adjust: exact;
}
main {
  height: 296mm;
  padding: 11mm 12mm;
  position: relative;
  break-after: page;
}
main:last-child {
  break-after: auto;
}
.row,
footer,
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
header,
footer {
  font-size: 9pt;
  color: #50666b;
}
header {
  border-top: 4px solid #266a64;
  padding-top: 10px;
}
h1 {
  font-size: 22pt;
  letter-spacing: -0.7px;
  margin: 12px 0 3px;
}
h2 {
  font-size: 14pt;
  margin: 0;
}
i {
  font: 700 11pt Viaje;
  color: #165d58;
  background: #e1f1ec;
  padding: 6px;
  border-radius: 6px;
  margin-right: 10px;
}
summary {
  display: flex;
  justify-content: space-between;
  background: #e7f2ef;
  padding: 12px 15px;
  border-radius: 9px;
  margin: 12px 0;
  color: #164e49;
}
summary b {
  display: block;
  font-size: 13pt;
}
article {
  border: 1px solid #c5d6d3;
  border-left: 4px solid #487ba4;
  border-radius: 11px;
  padding: 16px 18px 13px;
  margin-top: 15px;
  break-inside: avoid;
}
main.detail article {
  padding-block: 22px;
  margin-top: 24px;
}
main.detail section {
  padding-block: 15px;
}
.sub,
small,
em {
  font: 9.5pt Viaje;
  color: #50666b;
}
.sub {
  margin-top: 7px;
}
.row > b {
  font-size: 14pt;
}
section {
  display: grid;
  grid-template-columns: 1fr 0.75fr 1fr;
  gap: 22px;
  border-block: 1px solid #d5e0de;
  margin-top: 12px;
  padding: 10px 0;
  align-items: center;
}
strong {
  display: block;
  font-size: 16pt;
}
section b {
  text-align: center;
  background: #eaf3fa;
  color: #345a79;
  padding: 10px;
  border-radius: 8px;
}
p {
  margin: 10px 0;
}
.cols {
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  gap: 16px;
}
.cols > div {
  padding: 9px 0;
}
aside {
  background: #fff7e6;
  color: #64471c;
  padding: 9px 12px;
  border-radius: 8px;
}
nav {
  display: flex;
  gap: 23px;
  margin-top: 10px;
}
a,
b {
  color: #165e58;
}
a {
  font-weight: bold;
  font-size: 9.5pt;
  text-underline-offset: 3px;
}
.wait {
  margin: 8px 0 0 15px;
  color: #365b59;
  font-weight: 600;
}
.warn {
  color: #995218;
}
footer {
  position: absolute;
  bottom: 9mm;
  left: 12mm;
  right: 12mm;
  padding-top: 9px;
  border-top: 1px solid #c5d6d3;
}
main {
  break-after: page;
}
main:last-child {
  break-after: auto;
}
.wait {
  width: 93%;
  margin: 12px auto;
  text-align: center;
  padding: 10px 12px;
  border: 1px solid #afcfca;
  border-radius: 10px;
  background: #edf7f4;
  break-inside: avoid;
}
.warn {
  border-color: #e4c384;
  background: #fff5df;
  color: #895115;
}
footer a {
  color: #19665b;
}
article {
  break-inside: avoid;
}
summary {
  margin: 20px auto;
  padding: 16px;
}
.overview {
  border-left-color: #23766c;
  padding: 18px 15px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 10pt;
  margin-top: 12px;
  font-variant-numeric: tabular-nums;
}
th,
td {
  text-align: left;
  padding: 10px 6px;
  white-space: normal;
}
th {
  background: #edf4f2;
  color: #48635e;
}
td {
  border-top: 1px solid #dee8e6;
}
td:first-child {
  font-weight: bold;
  color: #175d53;
}
.trip {
  display: grid;
  align-items: center;
  grid-template-columns: 48px 1fr 100px 100px 48px;
  gap: 6px;
  border-bottom: 1px solid #d5e0de;
  padding: 12px 0;
}
.trip i {
  font-style: normal;
}
main.detail article {
  margin-top: 15px;
  padding-block: 17px;
}
main.detail section {
  padding-block: 12px;
}
main {
  width: 210mm;
  background: white;
  overflow-wrap: anywhere;
}
nav {
  flex-wrap: wrap;
  row-gap: 6px;
}
.row {
  gap: 10px;
}
.row > b,
.sub span {
  white-space: nowrap;
}
aside,
.cols > div,
.memo {
  white-space: pre-wrap;
}
.cols > :only-child {
  grid-column: 1/-1;
}
.memo {
  margin-top: 12px;
}
h1,
.overview,
.trip,
article {
  overflow-wrap: anywhere;
}
`;
