/** "₹1,24,990", and "₹12.50" when there are paise: the price a customer sees is the price they pay. */
export const rupees = (n: number | null | undefined, decimals = 0) => {
  const v = Math.round((n ?? 0) * 100) / 100;
  const d = Number.isInteger(v) ? decimals : 2;
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};

/** "28 Dec, 1:31 pm", India time wherever the phone is */
export const indiaTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
