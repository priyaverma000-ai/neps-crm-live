'use strict';
/* Starting values. Anything changed in the CRM is saved in the database and wins over these. */
const STAGES = {
 "new": "New",
 "attempted": "Attempted",
 "contacted": "Contacted",
 "qualified": "Interested",
 "visit": "School visit",
 "application": "Applied",
 "admitted": "Admitted",
 "lost": "Lost"
};
const RANK = { new: 0, attempted: 1, contacted: 2, qualified: 3, visit: 4, application: 5, admitted: 6, lost: 0 };
const DEFAULTS = {
 "name": "New Era Public School Dwarka",
 "phone": "",
 "branches": [
  "Dwarka",
  "Naraina"
 ],
 "grades": [
  "Nursery",
  "KG",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12"
 ],
 "sources": [
  "Phone call",
  "Walk-in",
  "Website",
  "Facebook Ads",
  "Instagram Ads",
  "Google Ads",
  "WhatsApp",
  "Referral",
  "School event",
  "JustDial"
 ],
 "autoAssign": true,
 "dispositions": [
  {
   "name": "No answer",
   "stage": "attempted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Busy",
   "stage": "attempted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Switched off",
   "stage": "attempted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Call disconnected",
   "stage": "attempted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Out of service",
   "stage": "attempted",
   "fu": false,
   "stop": false
  },
  {
   "name": "Contacted",
   "stage": "contacted",
   "fu": false,
   "stop": false
  },
  {
   "name": "Details shared",
   "stage": "contacted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Follow-up",
   "stage": "contacted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Call back",
   "stage": "contacted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Exploring schools",
   "stage": "contacted",
   "fu": true,
   "stop": false
  },
  {
   "name": "Interested",
   "stage": "qualified",
   "fu": true,
   "stop": false
  },
  {
   "name": "Will wait for list",
   "stage": "qualified",
   "fu": true,
   "stop": false
  },
  {
   "name": "School visit planned",
   "stage": "visit",
   "fu": true,
   "stop": false
  },
  {
   "name": "School visited",
   "stage": "visit",
   "fu": true,
   "stop": false
  },
  {
   "name": "Applied",
   "stage": "application",
   "fu": true,
   "stop": false
  },
  {
   "name": "Admission done",
   "stage": "admitted",
   "fu": false,
   "stop": false
  },
  {
   "name": "Not interested",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Out of budget",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Distance issue",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Took admission in a different school",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Existing student",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Not inquired",
   "stage": "lost",
   "fu": false,
   "stop": false
  },
  {
   "name": "Wrong number",
   "stage": "lost",
   "fu": false,
   "stop": true
  },
  {
   "name": "Number does not exist",
   "stage": "lost",
   "fu": false,
   "stop": true
  },
  {
   "name": "Do not contact",
   "stage": "lost",
   "fu": false,
   "stop": true
  }
 ]
};
const TEMPLATES = {
 "t0": {
  "channel": "whatsapp",
  "name": "Welcome",
  "subject": "",
  "body": "Hello {{parent_name}}, thank you for your admission enquiry at {{school_name}} for {{grade}}. {{counsellor_name}} from our admissions team will call you shortly. You can also reply here with any question."
 },
 "t1": {
  "channel": "whatsapp",
  "name": "School visit reminder",
  "subject": "",
  "body": "Hello {{parent_name}}, this is a reminder of your visit to {{school_name}} on {{followup_date}} at {{followup_time}}. Please reply here if you need to change the time."
 },
 "t2": {
  "channel": "whatsapp",
  "name": "Sorry we missed you",
  "subject": "",
  "body": "Hello {{parent_name}}, we tried to call you about your admission enquiry at {{school_name}}. Please reply with a good time and {{counsellor_name}} will call you back."
 },
 "t3": {
  "channel": "email",
  "name": "Thank you for your enquiry",
  "subject": "Your admission enquiry at {{school_name}}",
  "body": "Dear {{parent_name}},\n\nThank you for considering {{school_name}} for {{student_name}}. We have received your enquiry for {{grade}}.\n\n{{counsellor_name}} from our admissions team will call you shortly to answer your questions and arrange a school visit. If you would like to speak sooner, please call {{school_phone}}.\n\nWarm regards,\nAdmissions team\n{{school_name}}"
 },
 "t4": {
  "channel": "email",
  "name": "School visit confirmed",
  "subject": "Your visit to {{school_name}} on {{followup_date}}",
  "body": "Dear {{parent_name}},\n\nWe look forward to welcoming you on {{followup_date}} at {{followup_time}}.\n\nPlease bring {{student_name}} along if you can. {{counsellor_name}} will meet you at reception and show you around. To change the time, call {{school_phone}}.\n\nWarm regards,\nAdmissions team\n{{school_name}}"
 },
 "t5": {
  "channel": "email",
  "name": "Three-day follow-up",
  "subject": "Can we help with {{student_name}}'s admission?",
  "body": "Dear {{parent_name}},\n\nWe wanted to check whether you still have questions about {{grade}} at {{school_name}}.\n\nThe best way to get to know the school is to see it. Reply to this email with a day that suits you, or call {{school_phone}}, and we will arrange a visit.\n\nWarm regards,\n{{counsellor_name}}\n{{school_name}}"
 }
};
const RULES = {
 "r0": {
  "name": "WhatsApp welcome",
  "trigger": "created",
  "disposition": "",
  "template": "t0",
  "minutes": 0,
  "onlyNew": false,
  "active": true
 },
 "r1": {
  "name": "Email welcome",
  "trigger": "created",
  "disposition": "",
  "template": "t3",
  "minutes": 0,
  "onlyNew": false,
  "active": false
 },
 "r2": {
  "name": "Email nudge if nobody has responded",
  "trigger": "created",
  "disposition": "",
  "template": "t5",
  "minutes": 4320,
  "onlyNew": true,
  "active": false
 },
 "r3": {
  "name": "WhatsApp after a missed call",
  "trigger": "disposition",
  "disposition": "No answer",
  "template": "t2",
  "minutes": 0,
  "onlyNew": false,
  "active": true
 },
 "r4": {
  "name": "Email visit confirmation",
  "trigger": "disposition",
  "disposition": "School visit planned",
  "template": "t4",
  "minutes": 0,
  "onlyNew": false,
  "active": false
 },
 "r5": {
  "name": "WhatsApp visit reminder, one day before",
  "trigger": "before",
  "disposition": "School visit planned",
  "template": "t1",
  "minutes": 1440,
  "onlyNew": false,
  "active": true
 }
};
const ICONS = {
 "ask": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8v.1\"/>",
 "sync": "<path d=\"M20 11a8 8 0 0 0-14.3-4M4 13a8 8 0 0 0 14.3 4M5 3v4h4M19 21v-4h-4\"/>",
 "window": "<path d=\"M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5\"/>",
 "home": "<path d=\"M3 12 12 4l9 8\"/><path d=\"M5 10v10h14V10\"/>",
 "chart": "<path d=\"M4 20V10M10 20V4M16 20v-7M21 20H3\"/>",
 "users": "<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.2.8 3.5 2.8 3.5 5.6\"/>",
 "clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3.5 2\"/>",
 "bolt": "<path d=\"M13 2 4 14h7l-1 8 9-12h-7z\"/>",
 "plug": "<path d=\"M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4\"/>",
 "chat": "<path d=\"M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12z\"/>",
 "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/>",
 "phone": "<path d=\"M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z\"/>",
 "bell": "<path d=\"M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0\"/>",
 "gear": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1\"/>",
 "team": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7\"/>",
 "plus": "<path d=\"M12 5v14M5 12h14\"/>",
 "out": "<path d=\"M9 4H5v16h4M15 8l4 4-4 4M19 12H9\"/>",
 "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m21 21-4.5-4.5\"/>",
 "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
 "link": "<path d=\"M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17\"/>",
 "copy": "<rect x=\"9\" y=\"9\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M5 15V5a1 1 0 0 1 1-1h9\"/>"
};
