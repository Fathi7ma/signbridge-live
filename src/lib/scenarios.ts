import { ScenarioConfig, ScenarioId } from "./types";

export const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  clinic: {
    id: "clinic",
    name: "Clinic & Pharmacy",
    subtitle: "Dosage, registration, and consultation instructions",
    staffSamples: [
      {
        label: "Antibiotic Dosage",
        text: "Take one yellow pill two times a day after food for five days. Drink plenty of water and come back if the fever does not go down.",
      },
      {
        label: "Counter Payment",
        text: "Your total consultation and medicine fee is RM 35.50. Please wait at Seat 4 and collect your receipt at Counter 2.",
      },
      {
        label: "Allergy Check",
        text: "Before I prescribe this painkiller, do you have any drug allergies, especially to penicillin or aspirin?",
      },
    ],
    replyTiles: [
      {
        id: "c1",
        label: "Yes, I understand",
        sublabel: "Confirm & proceed",
        intent: "Yes, I understand clearly. Thank you.",
        icon: "check",
      },
      {
        id: "c2",
        label: "Please repeat slowly",
        sublabel: "Need clearer explanation",
        intent: "Could you please repeat that a bit slower?",
        icon: "repeat",
      },
      {
        id: "c3",
        label: "I have a drug allergy",
        sublabel: "Important medical alert",
        intent: "Wait, I have a medication allergy. Please check before prescribing.",
        icon: "alert",
      },
      {
        id: "c4",
        label: "How much is the total?",
        sublabel: "Ask for price",
        intent: "Excuse me, how much is the total fee?",
        icon: "money",
      },
      {
        id: "c5",
        label: "Where do I wait?",
        sublabel: "Ask for directions",
        intent: "Which counter or waiting area should I go to?",
        icon: "clock",
      },
      {
        id: "c6",
        label: "Need medical cert (MC)",
        sublabel: "Request document",
        intent: "May I also get a medical certificate and receipt, please?",
        icon: "receipt",
      },
    ],
  },
  hawker: {
    id: "hawker",
    name: "Hawker & Cafe",
    subtitle: "Orders, spice levels, allergens, and payment",
    staffSamples: [
      {
        label: "Char Kuey Teow Order",
        text: "Char Kuey Teow small is RM 8, large is RM 10. Got cockles, prawns, and lard. Want spicy or no spicy?",
      },
      {
        label: "Wait Time & Table",
        text: "Wait about 10 minutes ya, very crowded now. Later I bring to your table, just pay cash or Touch 'n Go QR.",
      },
      {
        label: "Allergen Warning",
        text: "This curry mee soup got prawn paste and peanut in the satay sauce, cannot take out.",
      },
    ],
    replyTiles: [
      {
        id: "h1",
        label: "No spicy, please",
        sublabel: "Mild / zero chili",
        intent: "No spicy for me, please. Thank you.",
        icon: "no",
      },
      {
        id: "h2",
        label: "No peanuts or shellfish",
        sublabel: "Allergy restriction",
        intent: "I have a food allergy, so please no peanuts and no shellfish.",
        icon: "alert",
      },
      {
        id: "h3",
        label: "Pay by QR / e-Wallet",
        sublabel: "Touch 'n Go / DuitNow",
        intent: "Can I pay using DuitNow or Touch 'n Go QR?",
        icon: "money",
      },
      {
        id: "h4",
        label: "Takeaway (Tapau)",
        sublabel: "Pack to go",
        intent: "I would like to takeaway, please.",
        icon: "receipt",
      },
      {
        id: "h5",
        label: "How long to wait?",
        sublabel: "Check queue time",
        intent: "Roughly how many minutes will it take?",
        icon: "clock",
      },
      {
        id: "h6",
        label: "Yes, that is correct",
        sublabel: "Confirm order",
        intent: "Yes, that order is correct. Thank you!",
        icon: "check",
      },
    ],
  },
  bank: {
    id: "bank",
    name: "Bank & Counter",
    subtitle: "Forms, IC verification, queue numbers, and fees",
    staffSamples: [
      {
        label: "IC & Signature",
        text: "Please show me your original MyKad and sign at the bottom right box of this form. Do not write in the shaded area.",
      },
      {
        label: "Queue Redirect",
        text: "For card replacement, please take number B-104 and wait at Level 2 Counter 5. Processing fee is RM 12.",
      },
      {
        label: "Verification Step",
        text: "We will send a 6-digit TAC code to your phone number ending in 8821. Please check and tell me when it arrives.",
      },
    ],
    replyTiles: [
      {
        id: "b1",
        label: "Here is my IC / card",
        sublabel: "Ready to verify",
        intent: "Here is my identification card. Please let me know where to sign.",
        icon: "check",
      },
      {
        id: "b2",
        label: "Where should I sign?",
        sublabel: "Point to form box",
        intent: "Could you please point to the exact box where I need to sign?",
        icon: "help",
      },
      {
        id: "b3",
        label: "Please write it down",
        sublabel: "Need written confirmation",
        intent: "Could you please write down the number or instructions for me?",
        icon: "repeat",
      },
      {
        id: "b4",
        label: "What is the fee?",
        sublabel: "Check charges",
        intent: "Is there any processing fee for this service?",
        icon: "money",
      },
      {
        id: "b5",
        label: "I didn't receive the code",
        sublabel: "TAC / SMS issue",
        intent: "I have not received the SMS verification code yet.",
        icon: "alert",
      },
      {
        id: "b6",
        label: "Need a printed receipt",
        sublabel: "Request copy",
        intent: "May I have a printed receipt for my records, please?",
        icon: "receipt",
      },
    ],
  },
};
