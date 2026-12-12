// This is the dealer's fixed signal for a resident Keeper. It says
// nothing about the reliability of a human's messages.
export const signalTruth = 0.46
export const seals = ['Sun', 'Moon', 'Star']
export const claimLine = (i) => 'Keeper claims ' + seals[i] + ' · They may be bluffing'
