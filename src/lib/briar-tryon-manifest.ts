import type { ClosetItem } from '../types';

export type BriarBox = readonly [number, number, number, number];

export const BRIAR_HAIR_BOX: BriarBox = [480, 250, 320, 340] as const;

export const BRIAR_SHAPE_META: Readonly<Record<string, { file: string; box: BriarBox; isOpen: boolean }>> = {
  'tank': { file: 'shape_tank.webp', box: [340, 250, 600, 740], isOpen: false },
  'tee': { file: 'shape_tee.webp', box: [340, 250, 600, 740], isOpen: false },
  'blouse_ss': { file: 'shape_blouse_ss.webp', box: [340, 250, 600, 740], isOpen: false },
  'buttondown': { file: 'shape_buttondown.webp', box: [340, 250, 600, 740], isOpen: false },
  'lstee': { file: 'shape_lstee.webp', box: [340, 250, 600, 740], isOpen: false },
  'vneck': { file: 'shape_vneck.webp', box: [340, 250, 600, 740], isOpen: false },
  'cardigan': { file: 'shape_cardigan.webp', box: [340, 250, 600, 740], isOpen: true },
  'blazer': { file: 'shape_blazer.webp', box: [340, 250, 600, 740], isOpen: true },
  'jacket': { file: 'shape_jacket.webp', box: [340, 250, 600, 740], isOpen: true },
  'puffer': { file: 'shape_puffer.webp', box: [340, 250, 600, 740], isOpen: true },
  'vest': { file: 'shape_vest.webp', box: [340, 250, 600, 740], isOpen: true },
  'coat': { file: 'shape_coat.webp', box: [340, 250, 600, 1080], isOpen: true },
  'shorts': { file: 'shape_shorts.webp', box: [340, 680, 600, 960], isOpen: false },
  'miniskirt': { file: 'shape_miniskirt.webp', box: [340, 680, 600, 960], isOpen: false },
  'midiskirt': { file: 'shape_midiskirt.webp', box: [340, 680, 600, 960], isOpen: false },
  'slim_pants': { file: 'shape_slim_pants.webp', box: [340, 680, 600, 960], isOpen: false },
  'wide_pants': { file: 'shape_wide_pants.webp', box: [340, 680, 600, 960], isOpen: false },
  'minidress_ss': { file: 'shape_minidress_ss.webp', box: [340, 250, 600, 1340], isOpen: false },
  'minidress_ls': { file: 'shape_minidress_ls.webp', box: [340, 250, 600, 1340], isOpen: false },
  'mididress_sl': { file: 'shape_mididress_sl.webp', box: [340, 250, 600, 1340], isOpen: false },
  'mididress_ss': { file: 'shape_mididress_ss.webp', box: [340, 250, 600, 1340], isOpen: false },
  'maxidress': { file: 'shape_maxidress.webp', box: [340, 250, 600, 1340], isOpen: false },
  'jumpsuit': { file: 'shape_jumpsuit.webp', box: [340, 250, 600, 1340], isOpen: false },
  'swimsuit': { file: 'shape_swimsuit.webp', box: [340, 250, 600, 1340], isOpen: false },
  'acc_scarf': { file: 'shape_acc_scarf.webp', box: [460, 230, 360, 480], isOpen: false },
  'acc_belt': { file: 'shape_acc_belt.webp', box: [450, 700, 380, 130], isOpen: false },
  'acc_hat': { file: 'shape_acc_hat.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_cap': { file: 'shape_acc_cap.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_sunhat': { file: 'shape_acc_sunhat.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_fedora': { file: 'shape_acc_fedora.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_earmuffs': { file: 'shape_acc_earmuffs.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_beanie': { file: 'shape_acc_beanie.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_gloves': { file: 'shape_acc_gloves.webp', box: [480, 20, 320, 240], isOpen: false },
  'acc_scarf_winter': { file: 'shape_acc_scarf_winter.webp', box: [460, 230, 360, 480], isOpen: false },
};

export const BRIAR_SHOE_META: Readonly<Record<string, { file: string; box: BriarBox }>> = {
  'heels': { file: 'shoe_heels.png', box: [420, 1140, 440, 560] },
  'sneakers': { file: 'shoe_sneakers.png', box: [420, 1140, 440, 560] },
  'flats': { file: 'shoe_flats.png', box: [420, 1140, 440, 560] },
  'sandals': { file: 'shoe_sandals.png', box: [420, 1140, 440, 560] },
  'ankle_boots': { file: 'shoe_ankle_boots.png', box: [420, 1140, 440, 560] },
  'tall_boots': { file: 'shoe_tall_boots.png', box: [420, 1140, 440, 560] },
  'loafers': { file: 'shoe_loafers.png', box: [420, 1140, 440, 560] },
  'strappy_heels': { file: 'shoe_strappy_heels.png', box: [420, 1140, 440, 560] },
};

export interface BriarFittedMeta {
  file: string;
  shape: string;
  box: BriarBox;
  isOpen: boolean;
}

// Populated strictly with real AI Virtual Try-On cutouts (no pixel-warped raw flat-lay overlays).
export const BRIAR_FITTED_ITEMS: Readonly<Record<string, BriarFittedMeta>> = {
  'briar-9142': { file: 'briar-9142.webp', shape: 'slim_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9144': { file: 'briar-9144.webp', shape: 'wide_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9146': { file: 'briar-9146.webp', shape: 'wide_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9155': { file: 'briar-9155.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9157': { file: 'briar-9157.webp', shape: 'mididress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9158': { file: 'briar-9158.webp', shape: 'mididress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9159': { file: 'briar-9159.webp', shape: 'minidress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9160': { file: 'briar-9160.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9161': { file: 'briar-9161.webp', shape: 'wide_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9162': { file: 'briar-9162.webp', shape: 'wide_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9176': { file: 'briar-9176.webp', shape: 'shorts', box: [340, 680, 600, 960], isOpen: false },
  'briar-9177': { file: 'briar-9177.webp', shape: 'miniskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9178': { file: 'briar-9178.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9179': { file: 'briar-9179.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9180': { file: 'briar-9180.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9182': { file: 'briar-9182.webp', shape: 'miniskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9268': { file: 'briar-9268.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9269': { file: 'briar-9269.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9270': { file: 'briar-9270.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9271': { file: 'briar-9271.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9274': { file: 'briar-9274.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9277': { file: 'briar-9277.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9278': { file: 'briar-9278.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9279': { file: 'briar-9279.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9280': { file: 'briar-9280.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9286': { file: 'briar-9286.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9288': { file: 'briar-9288.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9289': { file: 'briar-9289.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9290': { file: 'briar-9290.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9292': { file: 'briar-9292.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9293': { file: 'briar-9293.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9294': { file: 'briar-9294.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9295': { file: 'briar-9295.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9296': { file: 'briar-9296.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9299': { file: 'briar-9299.webp', shape: 'miniskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9300': { file: 'briar-9300.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9301': { file: 'briar-9301.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9305': { file: 'briar-9305.webp', shape: 'tank', box: [340, 250, 600, 740], isOpen: false },
  'briar-9310': { file: 'briar-9310.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9313': { file: 'briar-9313.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9341': { file: 'briar-9341.webp', shape: 'cardigan', box: [340, 250, 600, 740], isOpen: true },
  'briar-9344': { file: 'briar-9344.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9350': { file: 'briar-9350.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9353': { file: 'briar-9353.webp', shape: 'cardigan', box: [340, 250, 600, 740], isOpen: true },
  'briar-9354': { file: 'briar-9354.webp', shape: 'cardigan', box: [340, 250, 600, 740], isOpen: true },
  'briar-9364': { file: 'briar-9364.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9366': { file: 'briar-9366.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9369': { file: 'briar-9369.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9370': { file: 'briar-9370.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9371': { file: 'briar-9371.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9373': { file: 'briar-9373.webp', shape: 'blazer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9374': { file: 'briar-9374.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9376': { file: 'briar-9376.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9379': { file: 'briar-9379.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9380': { file: 'briar-9380.webp', shape: 'blazer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9382': { file: 'briar-9382.webp', shape: 'blazer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9385': { file: 'briar-9385.webp', shape: 'blazer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9386': { file: 'briar-9386.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9387': { file: 'briar-9387.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9390': { file: 'briar-9390.webp', shape: 'blazer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9392': { file: 'briar-9392.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9394': { file: 'briar-9394.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9396': { file: 'briar-9396.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9397': { file: 'briar-9397.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9401': { file: 'briar-9401.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9404': { file: 'briar-9404.webp', shape: 'blouse_ss', box: [340, 250, 600, 740], isOpen: false },
  'briar-9412': { file: 'briar-9412.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9413': { file: 'briar-9413.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9415': { file: 'briar-9415.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9416': { file: 'briar-9416.webp', shape: 'minidress_ls', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9417': { file: 'briar-9417.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9418': { file: 'briar-9418.webp', shape: 'mididress_sl', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9419': { file: 'briar-9419.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9420': { file: 'briar-9420.webp', shape: 'mididress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9421': { file: 'briar-9421.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9422': { file: 'briar-9422.webp', shape: 'tank', box: [340, 250, 600, 740], isOpen: false },
  'briar-9423': { file: 'briar-9423.webp', shape: 'wide_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9429': { file: 'briar-9429.webp', shape: 'slim_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9430': { file: 'briar-9430.webp', shape: 'midiskirt', box: [340, 680, 600, 960], isOpen: false },
  'briar-9437': { file: 'briar-9437.webp', shape: 'blouse_ss', box: [340, 250, 600, 740], isOpen: false },
  'briar-9438': { file: 'briar-9438.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9439': { file: 'briar-9439.webp', shape: 'minidress_ls', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9441': { file: 'briar-9441.webp', shape: 'minidress_ls', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9442': { file: 'briar-9442.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9443': { file: 'briar-9443.webp', shape: 'tank', box: [340, 250, 600, 740], isOpen: false },
  'briar-9450': { file: 'briar-9450.webp', shape: 'maxidress', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9452': { file: 'briar-9452.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9454': { file: 'briar-9454.webp', shape: 'maxidress', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9457': { file: 'briar-9457.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9459': { file: 'briar-9459.webp', shape: 'tee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9464': { file: 'briar-9464.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
  'briar-9468': { file: 'briar-9468.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9469': { file: 'briar-9469.webp', shape: 'minidress_ls', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9471': { file: 'briar-9471.webp', shape: 'slim_pants', box: [340, 680, 600, 960], isOpen: false },
  'briar-9473': { file: 'briar-9473.webp', shape: 'maxidress', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9476': { file: 'briar-9476.webp', shape: 'mididress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9479': { file: 'briar-9479.webp', shape: 'maxidress', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9481': { file: 'briar-9481.webp', shape: 'shorts', box: [340, 680, 600, 960], isOpen: false },
  'briar-9482': { file: 'briar-9482.webp', shape: 'buttondown', box: [340, 250, 600, 740], isOpen: false },
  'briar-9489': { file: 'briar-9489.webp', shape: 'coat', box: [340, 250, 600, 1120], isOpen: true },
  'briar-9490': { file: 'briar-9490.webp', shape: 'maxidress', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9497': { file: 'briar-9497.webp', shape: 'puffer', box: [340, 250, 600, 740], isOpen: true },
  'briar-9505': { file: 'briar-9505.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9508': { file: 'briar-9508.webp', shape: 'jacket', box: [340, 250, 600, 740], isOpen: true },
  'briar-9510': { file: 'briar-9510.webp', shape: 'coat', box: [340, 250, 600, 1120], isOpen: true },
  'briar-9567': { file: 'briar-9567.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9576': { file: 'briar-9576.webp', shape: 'minidress_ss', box: [340, 250, 600, 1390], isOpen: false },
  'briar-9589': { file: 'briar-9589.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9590': { file: 'briar-9590.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9591': { file: 'briar-9591.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9592': { file: 'briar-9592.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9593': { file: 'briar-9593.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9594': { file: 'briar-9594.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9595': { file: 'briar-9595.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9596': { file: 'briar-9596.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9597': { file: 'briar-9597.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9598': { file: 'briar-9598.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9599': { file: 'briar-9599.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9604': { file: 'briar-9604.webp', shape: 'acc_scarf', box: [440, 220, 400, 520], isOpen: false },
  'briar-9608': { file: 'briar-9608.webp', shape: 'lstee', box: [340, 250, 600, 740], isOpen: false },
};

export function pickBriarShapeKey(item: ClosetItem, slot: 'top' | 'outer' | 'bottom' | 'belt' | 'neckwear' | 'hat'): string {
  const sub = (item.subcategory || '').toLowerCase();
  const name = (item.name || '').toLowerCase();
  const notes = (item.notes || '').toLowerCase();
  const txt = `${sub} ${name} ${notes}`;

  if (slot === 'belt') return 'acc_belt';
  if (slot === 'neckwear') return 'acc_scarf';
  if (slot === 'hat') return 'acc_hat';

  if (slot === 'bottom') {
    if (sub.includes('skirt') || name.includes('skirt')) {
      return txt.includes('mini length') || name.includes('mini') ? 'miniskirt' : 'midiskirt';
    }
    if (sub.includes('short')) return 'shorts';
    if (sub.includes('wide') || name.includes('wide') || name.includes('palazzo') || name.includes('culotte')) {
      return 'wide_pants';
    }
    return 'slim_pants';
  }

  if (slot === 'outer') {
    if (sub.includes('blazer') || name.includes('blazer')) return 'blazer';
    if (sub.includes('cardigan') || name.includes('cardigan')) return 'cardigan';
    if (sub.includes('vest') || name.includes('vest')) return 'vest';
    if (name.includes('puffer') || name.includes('down')) return 'puffer';
    if (sub.includes('coat') || name.includes('coat') || name.includes('trench') || txt.includes('midi length') || txt.includes('full length')) {
      return 'coat';
    }
    if (item.category === 'Sweaters & Knits' || sub.includes('sweater') || sub.includes('sweatshirt') || sub.includes('hoodie')) {
      if (txt.includes('v-neck')) return 'vneck';
      return 'lstee';
    }
    return 'jacket';
  }

  // slot === 'top' (includes Dresses & One-Pieces + Shirts & Tops)
  if (item.category === 'Dresses & One-Pieces' || sub.includes('dress') || sub.includes('swim') || sub.includes('jumpsuit') || sub.includes('romper')) {
    if (sub.includes('swim') || name.includes('bikini') || name.includes('swimsuit')) return 'swimsuit';
    if (sub.includes('jumpsuit') || name.includes('jumpsuit')) return 'jumpsuit';
    if (sub.includes('romper') || name.includes('romper') || name.includes('pajama')) return 'minidress_ss';
    if (sub.includes('maxi') || txt.includes('maxi length') || name.includes('maxi')) return 'maxidress';
    if (sub.includes('mini') || txt.includes('mini length') || name.includes('mini')) {
      return txt.includes('long-sleeve') || name.includes('long-sleeve') ? 'minidress_ls' : 'minidress_ss';
    }
    if (txt.includes('sleeveless') || name.includes('sleeveless')) return 'mididress_sl';
    if (txt.includes('long-sleeve') && name.includes('wrap')) return 'minidress_ls';
    return 'mididress_ss';
  }

  if (sub.includes('tank') || txt.includes('sleeveless')) return 'tank';
  if (sub.includes('t-shirt') || name.includes('tee')) {
    return txt.includes('long-sleeve') ? 'lstee' : 'tee';
  }
  if (sub.includes('button-down') || name.includes('button-down')) {
    return txt.includes('short-sleeve') ? 'blouse_ss' : 'buttondown';
  }
  if (sub.includes('blouse')) {
    return txt.includes('long-sleeve') ? 'buttondown' : 'blouse_ss';
  }
  if (sub.includes('long-sleeve') || txt.includes('long-sleeve')) return 'lstee';
  if (txt.includes('v-neck')) return 'blouse_ss';
  return 'tee';
}

export function pickBriarShoeKey(item: ClosetItem): string {
  const sub = (item.subcategory || '').toLowerCase();
  const name = (item.name || '').toLowerCase();
  const notes = (item.notes || '').toLowerCase();
  const txt = `${sub} ${name} ${notes}`;
  if (sub.includes('boot') || name.includes('boot')) {
    if (txt.includes('ankle') || txt.includes('chelsea') || txt.includes('bootie')) return 'ankle_boots';
    return 'tall_boots';
  }
  if (sub.includes('sneaker') || name.includes('sneaker') || name.includes('trainer')) return 'sneakers';
  if (sub.includes('sandal') || sub.includes('slide') || name.includes('sandal') || name.includes('slide') || name.includes('flip')) {
    return 'sandals';
  }
  if (sub.includes('heel') || name.includes('heel') || name.includes('pump') || name.includes('stiletto') || name.includes('wedge')) {
    return 'heels';
  }
  return 'flats';
}
