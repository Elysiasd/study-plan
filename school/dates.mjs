// One date shape per context: words in sentences, MM/DD in dense rows.
export const dateText = iso => `${Number(iso.slice(5, 7))} 月 ${Number(iso.slice(8, 10))} 日`;
export const dateShort = iso => iso.slice(5).replace('-', '/');
