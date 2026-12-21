export type CoutProduitDto = {
  id?: string;
  produitCode?: string;
  produitLibelle?: string;
  coutAchat?: number;
  coutProduction?: number;
  coutRevient?: number;
  methodeStock?: string;
  periodeId?: string;
  coutMainOeuvre?: number;
  chiffreAffaires?: number;
  chargesVariables?: number;
  chargesFixesSpecifiques?: number;
  quantitePrevue?: number;
  quantiteReelle?: number;
};
