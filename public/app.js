const app = document.querySelector("#app"),
  toast = document.querySelector("#toast");
const state = {
  token: localStorage.getItem("eyetrack_token"),
  user: null,
  data: null,
  consultations: [],
  page: "overview",
  search: "",
  appointmentView: "list",
  calendarMonth: dateInput(0).slice(0, 7),
  calendarData: [],
  selectedAppointmentDate: dateInput(0),
  selectedAppointments: [],
  historyFrom: dateInput(-1),
  historyTo: dateInput(-1),
  historyAppointments: [],
  availability: null,
  listVisible: { patients: 10, accounts: 10, queue: 10 },
  patientChartMonth: dateInput(0).slice(0, 7),
  patientChartData: [],
  paymentMonth: dateInput(0).slice(0, 7),
  paymentRecords: null,
  paymentMonthTotal: 0,
  queueFilterDate: "",
  queueFilterTime: "",
  queueFilterStatus: "",
};
window.setInterval(function () {
  if (
    state.user &&
    state.user.role === "patient" &&
    !document.hidden &&
    !document.querySelector(".modal-backdrop")
  )
    api("/api/dashboard")
      .then(function (data) {
        if (state.user && state.user.role === "patient") {
          state.data = data;
          render();
        }
      })
      .catch(function () {});
}, 15000);
const roles = { staff: "Clinic staff", doctor: "Doctor", patient: "Patient" };
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c];
  });
}
function initials(n) {
  return String(n || "E")
    .split(" ")
    .map(function (x) {
      return x[0];
    })
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
function money(n) {
  return (
    "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })
  );
}
function notify(s) {
  toast.textContent = s;
  toast.classList.add("show");
  setTimeout(function () {
    toast.classList.remove("show");
  }, 2400);
}
async function api(url, opt) {
  opt = opt || {};
  opt.headers = Object.assign(
    { "Content-Type": "application/json" },
    state.token ? { Authorization: "Bearer " + state.token } : {},
    opt.headers || {},
  );
  var r = await fetch(url, opt),
    b = await r.json().catch(function () {
      return {};
    });
  if (!r.ok) throw Error(b.error || "Request failed.");
  return b;
}
function dateToday() {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
}
function login() {
  app.innerHTML =
    '<section class="login-shell"><div class="login-card"><img class="clinic-logo login-logo" src="/logo.jpg" alt="Doctor E Vision Care Clinic logo"><p class="eyebrow">PATIENT AND CLINIC PORTAL</p><h1>Good care starts<br>with a clear view.</h1><p class="muted">Sign in to your clinic workspace.</p><form id="login-form" class="login-form"><label>Email address<input name="email" type="email" value="staff@eyetrack.demo" required autocomplete="username"></label><label>Password<input name="password" type="password" value="eyeDemo123" required autocomplete="current-password"></label><button class="button primary full" type="submit">Sign in <span>→</span></button><p class="form-error" id="login-error"></p></form><div class="signup-prompt">New patient? <button type="button" id="open-registration">Create an account and book a visit</button></div><details class="demo-access"><summary>Clinic team demo accounts</summary><p>Staff: staff@eyetrack.demo<br>Doctor: doctor@eyetrack.demo<br>Patient: patient@eyetrack.demo<br>Password: eyeDemo123</p></details></div><aside class="login-art"><span class="pill">DOCTOR E VISION CARE CLINIC</span><div class="art-copy"><h2>One calm place<br>for every visit.</h2><p>Appointments, patient records, and visit updates in one simple clinic workspace.</p><div class="art-stat"><strong>01</strong><span>Mamburao Branch</span></div></div><div class="art-footer">Doctor E <span>Vision Care Clinic</span></div></aside></section>';
  document.querySelector("#login-form").onsubmit = async function (e) {
    e.preventDefault();
    var f = new FormData(e.currentTarget);
    try {
      var x = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({
          email: f.get("email"),
          password: f.get("password"),
        }),
      });
      state.token = x.token;
      state.user = x.user;
      localStorage.setItem("eyetrack_token", x.token);
      await load(false);
    } catch (err) {
      document.querySelector("#login-error").textContent = err.message;
    }
  };
  document.querySelector("#open-registration").onclick = registrationModal;
}
function dateInput(days) {
  var d = new Date();
  d.setDate(d.getDate() + (days || 0));
  return (
    d.getFullYear() +
    "-" +
    ("0" + (d.getMonth() + 1)).slice(-2) +
    "-" +
    ("0" + d.getDate()).slice(-2)
  );
}
function setTimeOptions(select, info) {
  var old=select.value,start=Number(info.startTime.slice(0,2))*60+Number(info.startTime.slice(3,5)),end=Number(info.endTime.slice(0,2))*60+Number(info.endTime.slice(3,5)),step=Number(info.slotMinutes)||30,html="";
  for(var minute=start;minute<end;minute+=step){var h=Math.floor(minute/60),m=minute%60,value=("0"+h).slice(-2)+":"+("0"+m).slice(-2),label=(h%12||12)+":"+("0"+m).slice(-2)+(h<12?" AM":" PM");html+='<option value="'+value+'">'+label+'</option>';}
  select.innerHTML=html;if(Array.from(select.options).some(function(o){return o.value===old}))select.value=old;
}
function timeLabel(value) { if(!value)return "";var p=String(value).slice(0,5).split(":"),h=Number(p[0]);return (h%12||12)+":"+p[1]+(h<12?" AM":" PM"); }
function attachAvailabilityCalendar(dateField,dateLabel,allowFullDate){
  dateField.type="hidden";var month=dateField.value.slice(0,7),dates={};
  var cal=document.createElement("div");cal.className="registration-calendar";cal.innerHTML='<div class="registration-calendar-head"><button type="button" data-calendar-shift="-1" aria-label="Previous month">‹</button><strong data-calendar-title></strong><button type="button" data-calendar-shift="1" aria-label="Next month">›</button></div><div class="registration-calendar-weekdays"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div><div class="registration-calendar-days"></div><div class="calendar-legend"><span>🟢 Available</span><span>🔴 Full or closed</span></div>';
  dateLabel.appendChild(cal);
  function draw(){var p=month.split("-").map(Number),first=new Date(p[0],p[1]-1,1),count=new Date(p[0],p[1],0).getDate(),cells="";cal.querySelector("[data-calendar-title]").textContent=first.toLocaleDateString("en-PH",{month:"long",year:"numeric"});for(var i=0;i<first.getDay();i++)cells+='<span class="registration-calendar-blank"></span>';for(var day=1;day<=count;day++){var date=month+"-"+("0"+day).slice(-2),status=dates[date]||"loading";if(date===allowFullDate&&status==="full")status="available";var label=status==="available"?"Available":status==="full"?"Fully booked":status==="unavailable"?"Closed":"Checking";cells+='<button type="button" class="registration-calendar-day '+(status==="available"?"is-available":"is-unavailable")+(date===dateField.value?" selected":"")+'" data-date="'+date+'" aria-label="'+date+", "+label+'" '+(status!=="available"?"disabled":"")+'><strong>'+day+'</strong><small>'+label+'</small></button>';}var grid=cal.querySelector(".registration-calendar-days");grid.innerHTML=cells;grid.querySelectorAll("[data-date]").forEach(function(b){b.onclick=function(){dateField.value=b.dataset.date;draw();dateField.dispatchEvent(new Event("change"));};});cal.querySelector('[data-calendar-shift="-1"]').disabled=month<=dateInput(0).slice(0,7);}
  async function load(value){month=value;dates={};draw();try{var result=await api("/api/appointments/availability/month?month="+encodeURIComponent(value));if(month===value){dates=result.dates||{};draw();}}catch(e){notify(e.message);}}
  cal.querySelectorAll("[data-calendar-shift]").forEach(function(b){b.onclick=function(){var p=month.split("-").map(Number),d=new Date(p[0],p[1]-1+Number(b.dataset.calendarShift),1),m=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2);if(m>=dateInput(0).slice(0,7))load(m);};});
  dateLabel.classList.add("wide");load(month);return cal;
}
function registrationModal() {
  var back = document.createElement("div");
  back.className = "modal-backdrop";
  back.innerHTML =
    '<form class="modal-card registration-card" role="dialog" aria-modal="true"><button type="button" class="modal-close" aria-label="Close">×</button><p class="eyebrow">NEW PATIENT</p><h2>Create your account</h2><p class="muted">Add your details and request an appointment. Clinic staff will update its status.</p><div class="form-grid"><label class="wide">Full name<input name="fullName" required autocomplete="name"></label><label>Age<input name="age" type="number" min="1" max="120" required></label><label>Phone number<input name="phone" type="tel" required autocomplete="tel"></label><label class="wide">Email address<input name="email" type="email" required autocomplete="email"></label><label class="wide">Password<input name="password" type="password" minlength="8" required autocomplete="new-password"><small>Use at least 8 characters.</small></label><label>Appointment date<input name="appointmentDate" type="date" min="' +
    dateInput(0) +
    '" value="' +
    dateInput(1) +
    '" required></label><label>Available time<select name="appointmentTime" required><option>08:30</option><option>09:00</option><option>09:30</option><option>10:00</option><option>10:30</option><option>11:00</option><option>13:00</option><option>13:30</option><option>14:00</option><option>14:30</option><option>15:00</option><option>15:30</option></select></label><label class="wide">Describe your concern<textarea name="concern" rows="3" maxlength="500" placeholder="Halimbawa: Malabo ang paningin ko kapag nagbabasa. / My vision feels blurry when reading."></textarea><small>Avoid names and contact details. Your doctor will assess the concern.</small></label><div class="wide ai-intake-tools"><button type="button" class="button secondary" data-ai-generate>✦ Magtanong sa AI</button><input type="hidden" name="aiGuidance"><div class="ai-intake-result" data-ai-result></div></div><label class="wide">Reason for visit<select name="reason" required><option>General eye check-up</option><option>Vision consultation</option><option>Follow-up visit</option><option>Eye drops / medication</option><option>Eyeglasses / lenses</option><option>Other</option></select></label></div><div class="modal-actions"><button class="button primary" type="submit">Create account and request visit</button></div><p class="form-error registration-error"></p></form>';
  document.body.append(back);
  back.querySelector(".modal-close").onclick = function () {
    back.remove();
  };
  var dateField = back.querySelector('[name="appointmentDate"]'), timeField = back.querySelector('[name="appointmentTime"]');
  dateField.type="hidden";
  var dateLabel=dateField.closest("label"),timeLabel=timeField.closest("label"),formGrid=back.querySelector(".form-grid");
  var fullNameLabel=formGrid.querySelector('[name="fullName"]').closest("label"),ageLabel=formGrid.querySelector('[name="age"]').closest("label"),phoneLabel=formGrid.querySelector('[name="phone"]').closest("label"),emailLabel=formGrid.querySelector('[name="email"]').closest("label"),passwordLabel=formGrid.querySelector('[name="password"]').closest("label"),concernLabel=formGrid.querySelector('[name="concern"]').closest("label"),reasonLabel=formGrid.querySelector('[name="reason"]').closest("label"),aiTools=formGrid.querySelector(".ai-intake-tools");
  var tabNav=document.createElement("div");tabNav.className="registration-tabs";tabNav.setAttribute("role","tablist");tabNav.innerHTML='<button type="button" role="tab" aria-selected="true" data-reg-tab="schedule">1 · Appointment schedule</button><button type="button" role="tab" aria-selected="false" data-reg-tab="details" disabled>2 · Patient details</button>';
  var schedulePane=document.createElement("section"),detailsPane=document.createElement("section");schedulePane.className="registration-pane active";schedulePane.dataset.regPane="schedule";detailsPane.className="registration-pane";detailsPane.dataset.regPane="details";detailsPane.hidden=true;
  schedulePane.append(dateLabel,timeLabel);detailsPane.append(fullNameLabel,ageLabel,phoneLabel,reasonLabel,emailLabel,passwordLabel,concernLabel,aiTools);
  formGrid.replaceChildren(tabNav,schedulePane,detailsPane);
  var actions=back.querySelector(".modal-actions"),submitButton=actions.querySelector('button[type="submit"]'),nextButton=document.createElement("button"),backButton=document.createElement("button");
  nextButton.type="button";nextButton.className="button primary";nextButton.textContent="Check availability & continue";nextButton.disabled=true;backButton.type="button";backButton.className="button secondary";backButton.textContent="Back";backButton.hidden=true;actions.insertBefore(backButton,submitButton);actions.insertBefore(nextButton,submitButton);submitButton.hidden=true;
  var currentTab="schedule",detailTab=tabNav.querySelector('[data-reg-tab="details"]');
  function showTab(tab){currentTab=tab;schedulePane.hidden=tab!=="schedule";detailsPane.hidden=tab!=="details";schedulePane.classList.toggle("active",tab==="schedule");detailsPane.classList.toggle("active",tab==="details");tabNav.querySelectorAll("[data-reg-tab]").forEach(function(b){b.setAttribute("aria-selected",String(b.dataset.regTab===tab));});nextButton.hidden=tab!=="schedule";backButton.hidden=tab!=="details";submitButton.hidden=tab!=="details";}
  function updateContinue(){var selected=timeField.selectedOptions[0];nextButton.disabled=!(availabilityReady&&selected&&!selected.disabled);detailTab.disabled=nextButton.disabled;}
  tabNav.querySelectorAll("[data-reg-tab]").forEach(function(b){b.onclick=function(){if(b.dataset.regTab==="schedule"||!b.disabled)showTab(b.dataset.regTab);};});
  nextButton.onclick=function(){if(nextButton.disabled){notify("Pumili muna ng available na date at oras.");return;}showTab("details");fullNameLabel.querySelector("input").focus();};backButton.onclick=function(){showTab("schedule");dateField.focus();};
  dateLabel.classList.add("appointment-first-field","wide");timeLabel.classList.add("appointment-first-field");
  var sessionField = back.querySelector('[name="reason"]'); sessionField.options[0].textContent = "Eye checking";
  var calendarMonth=dateField.value.slice(0,7),calendarDates={};
  var calendar=document.createElement("div");calendar.className="registration-calendar";calendar.innerHTML='<div class="registration-calendar-head"><button type="button" data-calendar-shift="-1" aria-label="Previous month">‹</button><strong data-calendar-title></strong><button type="button" data-calendar-shift="1" aria-label="Next month">›</button></div><div class="registration-calendar-weekdays"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div><div class="registration-calendar-days" data-calendar-days></div><div class="calendar-legend"><span>🟢 Available</span><span>🔴 Full or closed</span></div>';
  dateLabel.appendChild(calendar);
  function drawRegistrationCalendar(){
    var parts=calendarMonth.split("-").map(Number),year=parts[0],month=parts[1],first=new Date(year,month-1,1),total=new Date(year,month,0).getDate(),cells="";
    calendar.querySelector("[data-calendar-title]").textContent=first.toLocaleDateString("en-PH",{month:"long",year:"numeric"});
    for(var blank=0;blank<first.getDay();blank++)cells+='<span class="registration-calendar-blank"></span>';
    for(var day=1;day<=total;day++){var value=calendarMonth+"-"+("0"+day).slice(-2),status=calendarDates[value]||"loading",selected=value===dateField.value,label=status==="available"?"Available":status==="full"?"Fully booked":status==="unavailable"?"Closed":"Checking";cells+='<button type="button" class="registration-calendar-day '+(status==="available"?"is-available":"is-unavailable")+(selected?" selected":"")+'" data-registration-date="'+value+'" aria-label="'+value+", "+label+'" '+(status!=="available"?"disabled":"")+'><strong>'+day+'</strong><small>'+label+'</small></button>';}
    calendar.querySelector("[data-calendar-days]").innerHTML=cells;
    calendar.querySelectorAll("[data-registration-date]").forEach(function(b){b.onclick=function(){dateField.value=b.dataset.registrationDate;drawRegistrationCalendar();dateField.dispatchEvent(new Event("change"));};});
    var thisMonth=dateInput(0).slice(0,7);calendar.querySelector('[data-calendar-shift="-1"]').disabled=calendarMonth<=thisMonth;
  }
  async function loadRegistrationCalendar(month){calendarMonth=month;calendarDates={};drawRegistrationCalendar();try{var result=await api("/api/appointments/availability/month?month="+encodeURIComponent(month));if(calendarMonth===month){calendarDates=result.dates||{};drawRegistrationCalendar();}}catch(error){notify(error.message);}}
  calendar.querySelectorAll("[data-calendar-shift]").forEach(function(b){b.onclick=function(){var parts=calendarMonth.split("-").map(Number),next=new Date(parts[0],parts[1]-1+Number(b.dataset.calendarShift),1),month=next.getFullYear()+"-"+("0"+(next.getMonth()+1)).slice(-2);if(month>=dateInput(0).slice(0,7))loadRegistrationCalendar(month);};});
  loadRegistrationCalendar(calendarMonth);
  Array.from(timeField.options).forEach(function (o) { var h=Number(o.value.slice(0,2)); o.textContent=(h%12||12)+o.value.slice(2)+(h<12?" AM":" PM"); });
  var dateTimeNotice,availabilityReady=false;
  function validateSelectedTime(){
    if(!dateField.value||!timeField.value)return;
    var selected=timeField.selectedOptions[0],isAvailable=!!selected&&!selected.disabled;
    if(dateTimeNotice){dateTimeNotice.textContent=isAvailable?"🟢 Available ang napiling appointment: "+shortDate(dateField.value)+" · "+selected.textContent.replace(/ · Available$/,''):"🔴 Hindi available ang napiling oras. Pumili ng ibang oras o petsa.";dateTimeNotice.classList.toggle("availability-error",!isAvailable);}
    notify(isAvailable?"Available ang napiling appointment.":"Hindi available ang napiling oras.");
  }
  timeField.addEventListener("change",function(){validateSelectedTime();updateContinue();});
  dateField.addEventListener("change", async function () {
    if (!dateField.value) return;
    try {
      availabilityReady=false;updateContinue();
      timeField.disabled=true;
      var info=await api("/api/appointments/availability"); setTimeOptions(timeField,info); var booked = await api("/api/appointments/availability/by-date?date=" + encodeURIComponent(dateField.value)),weekday=new Date(dateField.value+"T00:00:00").getDay(),open=info.workingDays.includes(weekday);
      var taken = booked.map(function (v) { return String(v.appointment_time).slice(0, 5); });
      Array.from(timeField.options).forEach(function (o) { var parts=o.value.split(":"),t=Number(parts[0])*60+Number(parts[1]),start=Number(info.startTime.slice(0,2))*60+Number(info.startTime.slice(3,5)),end=Number(info.endTime.slice(0,2))*60+Number(info.endTime.slice(3,5)),unavailable=!open||t<start||t>=end||((t-start)%info.slotMinutes!==0)||taken.includes(o.value);o.disabled=unavailable;o.textContent=o.textContent.replace(/ · (Taken|Closed|Available)$/, "") + (taken.includes(o.value)?" · Taken":unavailable?" · Closed":" · Available"); });
      var available = Array.from(timeField.options).filter(function (o) { return !o.disabled; });
      var notice = back.querySelector("[data-registration-availability]");
      if (!notice) { notice = document.createElement("small"); notice.dataset.registrationAvailability = "1"; notice.className = "availability-message"; timeField.parentElement.appendChild(notice); }
      dateTimeNotice=notice;timeField.disabled=false;availabilityReady=true;
      if (timeField.selectedOptions[0]?.disabled) timeField.value = available[0]?.value || "";
      if (!available.length) { notice.textContent="🔴 Walang available na oras sa petsang ito. Pumili ng ibang date.";notice.classList.add("availability-error");notify("Hindi available ang petsang ito. Pumili ng ibang araw."); }
      else {notice.textContent="Pumili ng oras para makita agad kung available.";notice.classList.remove("availability-error");validateSelectedTime();}
      updateContinue();
    } catch (error) { timeField.disabled=false;notify(error.message); }
  });
  dateField.dispatchEvent(new Event("change"));
  back.querySelector("form").onsubmit = async function (e) {
    e.preventDefault();
    if(currentTab!=="details")return;
    if (!availabilityReady) { notify("Sandali, chine-check pa ang availability."); return; }
    if (timeField.selectedOptions[0]?.disabled) { notify("Occupied ang oras na ito. Pumili ng ibang schedule."); return; }
    var button = back.querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = "Submitting...";
    try {
      var result = await api("/api/register", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      state.token = result.token;
      state.user = result.user;
      localStorage.setItem("eyetrack_token", result.token);
      state.page = "overview";
      back.remove();
      await load(false);
      notify("Account created. Clinic staff will update your visit status.");
    } catch (error) {
      back.querySelector(".registration-error").textContent = error.message;
      button.disabled = false;
      button.textContent = "Create account and request visit";
    }
  };
  bindAiIntake(back.querySelector("form"));
  dateField.focus();
}
function label(p) {
  return (
    {
      overview: state.user.role === "patient" ? "My overview" : "Overview",
      patients: "Patients",
      queue:
        state.user.role === "patient" ? "My visits" : "Appointments & queue",
      inventory: "Inventory",
      payments: "Payments",
      accounts: "Patient accounts",
    }[p] || "Overview"
  );
}
function nav(p, t, i) {
  var showCount = p === "queue" && state.user.role !== "patient";
  return (
    '<button class="nav-link ' +
    (state.page === p ? "active" : "") +
    '" data-page="' +
    p +
    '"><span class="nav-icon">' +
    i +
    "</span>" +
    t +
    (showCount
      ? '<span class="nav-count">' + state.data.counts.waiting + "</span>"
      : "") +
    "</button>"
  );
}
function avatar(user, cls) {
  return user.profileImage
    ? '<img class="' +
        cls +
        ' avatar-photo" src="' +
        esc(user.profileImage) +
        '" alt="Profile photo">'
    : '<span class="' + cls + '">' + initials(user.name) + "</span>";
}
function shell(content) {
  var patient = state.user.role === "patient",
    staff = state.user.role === "staff";
  app.innerHTML =
    '<div class="app-shell"><aside class="sidebar"><a class="brand"><img class="clinic-logo" src="/logo.jpg" alt="Doctor E Vision Care Clinic logo"><span>Doctor E<small>VISION CARE CLINIC</small></span></a><div class="workspace-label">WORKSPACE</div><nav>' +
    (patient ? "" : nav("overview", "Overview", "◫")) +
    (patient ? "" : nav("patients", "Patients", "♙")) +
    (staff ? nav("accounts", "Patient accounts", "♙") : "") +
    nav("queue", patient ? "My visits" : "Appointments & queue", "≋") +
    (patient ? "" : nav("inventory", "Inventory", "▧")) +
    (staff ? nav("payments", "Payments", "₱") : "") +
    '</nav><div class="sidebar-bottom"><div class="help-card"><span class="help-icon">✳</span><strong>Need a hand?</strong><p>Keep the clinic moving, one visit at a time.</p></div><div class="profile sidebar-identity">' +
    avatar(state.user, "avatar") +
    '<span class="profile-copy"><strong>' +
    esc(state.user.name) +
    "</strong><small>" +
    roles[state.user.role] +
    '</small></span></div></div></aside><section class="main-area"><header class="topbar"><div class="mobile-brand"><img class="clinic-logo" src="/logo.jpg" alt="Doctor E Vision Care Clinic logo"> Doctor E</div><div class="crumb">Workspace <span>/</span> <b>' +
    label(state.page) +
    '</b></div><div class="top-actions"><span class="today">' +
    dateToday() +
    '</span><button id="open-profile" class="profile-top" type="button">' +
    avatar(state.user, "avatar small") +
    '<span>Profile</span></button><button class="logout-top" id="signout-top" type="button">Log out</button></div></header><main class="page-content">' +
    content +
    '</main><footer class="footer"><span>Doctor E Vision Care Clinic</span><span>Mamburao Branch</span></footer></section></div>';
  document.querySelectorAll("[data-page]").forEach(function (b) {
    b.onclick = function () {
      state.page = b.dataset.page;
      state.search = "";
      render();
    };
  });
  document.querySelectorAll("#open-profile").forEach(function (b) {
    b.onclick = profileModal;
  });
  var topLogout = document.querySelector("#signout-top");
  if (topLogout) topLogout.onclick = logout;
}
function aiIntakeFields() {
  return '<label class="wide">Describe your concern<textarea name="concern" rows="3" maxlength="500" placeholder="Magtanong o maglarawan sa Tagalog o English."></textarea><small>Pwede kang sumulat sa Tagalog, English, o Taglish. Your doctor will assess the concern.</small></label><div class="wide ai-intake-tools"><button type="button" class="button secondary" data-ai-generate>✦ Magtanong sa AI</button><input type="hidden" name="aiGuidance"><div class="ai-intake-result" data-ai-result></div></div>';
}
function bindAiIntake(form) {
  var button = form.querySelector("[data-ai-generate]");
  if (!button) return;
  var input = form.querySelector("[name=concern]"),
    hidden = form.querySelector("[name=aiGuidance]"),
    result = form.querySelector("[data-ai-result]");
  input.oninput = function () {
    hidden.value = "";
    result.innerHTML = "";
  };
  button.onclick = async function () {
    try {
      button.disabled = true;
      button.textContent = "Generating...";
      result.textContent = "Preparing a short visit note...";
      var data = await api("/api/ai/visit-intake", {
        method: "POST",
        body: JSON.stringify({ concern: input.value }),
      });
      hidden.value = data.guidance;
      result.innerHTML =
        "<strong>AI visit guidance</strong><p>" +
        esc(data.guidance).replace(/\n/g, "<br>") +
        "</p><small>General intake help only. A clinic professional will assess your concern.</small>";
      button.textContent = "✦ Refresh AI guidance";
    } catch (error) {
      result.textContent = error.message;
      button.textContent = "✦ Try AI guidance again";
    } finally {
      button.disabled = false;
    }
  };
}
function heading(title, sub, action) {
  return (
    '<div class="page-heading"><div><p class="eyebrow">DOCTOR E EYE CLINIC <span class="live-dot"></span> LIVE</p><h1>' +
    title +
    '</h1><p class="muted">' +
    sub +
    "</p></div>" +
    (action || "") +
    "</div>"
  );
}
function card(label, value, note, icon, color) {
  return (
    '<article class="stat-card"><div class="stat-top"><span>' +
    label +
    '</span><span class="stat-icon ' +
    color +
    '">' +
    icon +
    "</span></div><strong>" +
    value +
    "</strong><small>" +
    note +
    "</small></article>"
  );
}
function shortDate(value) {
  if (!value) return "—";
  var raw =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value).slice(0, 10);
  var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return "—";
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  ).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function patientLiveQueuePanel() {
  var live = state.data.liveQueue || {},
    current = live.current,
    visits = state.data.queue || [],
    myVisit =
      visits.find(function (v) {
        return v.status === "Waiting" || v.status === "In exam";
      }) || visits[0];
  var number = myVisit
    ? queueTicket(myVisit.queue_number, myVisit.appointment_date, myVisit.appointment_time)
    : live.status === "Done"
      ? '<span class="queue-empty">Done</span>'
      : live.status === "Cancelled"
        ? '<span class="queue-empty">Cancelled</span>'
        : '<span class="queue-empty">—</span>';
  var note = myVisit
    ? myVisit.status === "In exam"
      ? "Your visit is in progress."
      : "Assigned from your appointment date and time."
    : "No appointment is scheduled yet.";
  var serving = current
    ? queueTicket(current.queueNumber, current.appointmentDate, current.appointmentTime)
    : '<span class="queue-empty">No one right now</span>';
  return (
    '<section class="panel patient-live-panel"><div class="panel-heading"><div><div class="panel-title">Live appointment queue</div><div class="panel-subtitle">Next appointment and current clinic queue status</div></div><span class="live-label">● Refreshes every 15 seconds</span></div><div class="patient-live-grid"><div class="patient-live-item"><span>Your appointment number and date</span><strong>' +
    number +
    "</strong>" + (myVisit ? '<div class="patient-live-meta">'+pill(myVisit.status)+'</div>' : "") + "<small>" +
    esc(note) +
    '</small></div><div class="patient-live-item"><span>Now in consultation</span><strong>' +
    serving +
    "</strong><small>" +
    (current
      ? "Queue number, date, and time only."
      : "The clinic has not marked anyone as in consultation.") +
    "</small></div></div></section>"
  );
}
function queueTicket(number,date,time) {
  var value=Number(number),display=Number.isFinite(value)&&value>0?String(value).padStart(2,"0"):"—",detail=shortDate(date)+(time?" · "+timeLabel(time):"");
  return '<span class="queue-ticket"><span class="queue-ticket-mark">Q</span><span class="queue-ticket-copy"><small>QUEUE</small><strong>'+esc(display)+'</strong></span>'+(detail?'<span class="queue-ticket-detail">'+esc(detail)+'</span>':"")+'</span>';
}
function pill(s) {
  return (
    '<span class="status ' +
    String(s).toLowerCase().replace(" ", "-") +
    '"><i></i>' +
    esc(s) +
    "</span>"
  );
}
function rows(list, actions) {
  if (!list.length)
    return '<tr><td colspan="5" class="empty-cell">No visits scheduled.</td></tr>';
  return list
    .map(function (v) {
      var action = actions
        ? state.user.role === "doctor"
          ? (v.status === "Waiting"
            ? (String(v.appointment_date).slice(0,10) === dateInput(0) ? '<button class="text-button" data-start-exam="'+v.id+'">Start exam →</button> ' : '') + '<button class="text-button" data-reschedule="'+v.id+'">Reschedule</button>'
            : v.status === "In exam" ? '<button class="text-button consultation-btn" data-consult="'+v.id+'">Record exam →</button>'
            : v.status === "Done" && state.consultations.some(function(n){return String(n.appointment_id)===String(v.id);}) ? '<button class="text-button consultation-btn" data-consult="'+v.id+'">View / update exam</button>' : '')
          : v.status === "Waiting"
            ? '<div class="queue-actions">'+(String(v.appointment_date).slice(0,10) === dateInput(0) ? '<button class="button queue-action-primary" data-quick-status="'+v.id+'" data-next-status="In exam">Check in</button>' : '<span class="queue-upcoming">Upcoming</span>')+'<button class="text-button queue-action-cancel" data-quick-status="'+v.id+'" data-next-status="Cancelled">Cancel</button></div>'
            : v.status === "In exam"
              ? '<div class="queue-actions"><button class="text-button" data-quick-status="'+v.id+'" data-next-status="Waiting">Undo check-in</button><button class="text-button queue-action-cancel" data-quick-status="'+v.id+'" data-next-status="Cancelled">Cancel</button></div>'
              : '<span class="muted queue-action-locked">—</span>'
        : '<span class="reason">' + esc(v.reason) + "</span>";
      var when =
        (v.appointment_date ? shortDate(v.appointment_date) + " · " : "") +
        String(v.appointment_time).slice(0, 5);
      var number = Number(v.queue_number) || "—";
      return (
        '<tr><td><span class="queue-number">' +
        (typeof number === "number" ? ("0" + number).slice(-2) : number) +
        '</span></td><td><div class="person-cell"><span class="avatar table-avatar">' +
        initials(v.full_name) +
        "</span><span><strong>" +
        esc(v.full_name) +
        "</strong><small>" +
        esc(v.patient_no) +
        "</small>" +
        (v.ai_guidance
          ? '<details class="ai-note"><summary>AI intake suggestion</summary><p>' +
            esc(v.ai_guidance) +
            "</p></details>"
          : "") +
        "</span></div></td><td>" +
        when +
        "</td><td>" +
        pill(v.status) +
        "</td><td>" +
        action +
        "</td></tr>"
      );
    })
    .join("");
}
function queueCardActions(v) {
  if (state.user.role === "doctor") {
    if (v.status === "Waiting")
      return (String(v.appointment_date).slice(0, 10) === dateInput(0)
        ? '<button class="button queue-action-primary" data-start-exam="' + v.id + '">Start exam</button>'
        : "") + '<button class="text-button" data-reschedule="' + v.id + '">Reschedule</button>';
    if (v.status === "In exam")
      return '<button class="button queue-action-primary" data-consult="' + v.id + '">Record exam</button>';
    if (v.status === "Done" && state.consultations.some(function (n) { return String(n.appointment_id) === String(v.id); }))
      return '<button class="text-button" data-consult="' + v.id + '">View / update exam</button>';
    return '<span class="queue-action-locked">No action</span>';
  }
  if (v.status === "Waiting")
    return (String(v.appointment_date).slice(0, 10) === dateInput(0)
      ? '<button class="button queue-action-primary" data-quick-status="' + v.id + '" data-next-status="In exam">Check in</button>'
      : '<span class="queue-upcoming">Upcoming</span>') +
      '<button class="text-button queue-action-cancel" data-quick-status="' + v.id + '" data-next-status="Cancelled">Cancel</button>';
  if (v.status === "In exam")
    return '<button class="text-button" data-quick-status="' + v.id + '" data-next-status="Waiting">Undo check-in</button><button class="text-button queue-action-cancel" data-quick-status="' + v.id + '" data-next-status="Cancelled">Cancel</button>';
  return '<span class="queue-action-locked">No action</span>';
}
function groupQueueAppointments(list) {
  var groups = [], byPatient = Object.create(null);
  list.forEach(function (visit) {
    var key = String(visit.patient_id || visit.patient_no || visit.full_name);
    if (!byPatient[key]) {
      byPatient[key] = { patientId: key, fullName: visit.full_name, patientNo: visit.patient_no, visits: [] };
      groups.push(byPatient[key]);
    }
    byPatient[key].visits.push(visit);
  });
  return groups;
}
function queuePatientCard(group) {
  var visits = group.visits.map(function (visit) {
    var ai = visit.ai_guidance
      ? '<details class="ai-note queue-ai-note"><summary>AI intake suggestion</summary><p>' + esc(visit.ai_guidance) + '</p></details>'
      : "";
    return '<article class="queue-visit-card"><div class="queue-visit-main">' + queueTicket(visit.queue_number, visit.appointment_date, visit.appointment_time) +
      '<div class="queue-visit-reason"><small>VISIT REASON</small><strong>' + esc(visit.reason || "Eye check-up") + '</strong></div><div class="queue-visit-status">' + pill(visit.status) + '</div><div class="queue-actions">' + queueCardActions(visit) + '</div></div>' + ai + '</article>';
  }).join("");
  return '<section class="queue-patient-card"><div class="queue-patient-head"><span class="avatar table-avatar">' + initials(group.fullName) + '</span><span class="queue-patient-identity"><strong>' + esc(group.fullName) + '</strong><small>' + esc(group.patientNo) + '</small></span><span class="count-badge">' + group.visits.length + ' ' + (group.visits.length === 1 ? 'appointment' : 'appointments') + '</span></div><div class="queue-patient-visits">' + visits + '</div></section>';
}
function rescheduleAppointment(id) {
  var v=(state.data.queue||[]).find(function(x){return String(x.id)===String(id)});if(!v)return;
  var back=document.createElement("div");back.className="modal-backdrop";
  back.innerHTML='<form class="modal-card registration-card reschedule-card"><button type="button" class="modal-close">×</button><p class="eyebrow">DOCTOR SCHEDULING</p><h2>Reschedule visit</h2><p class="muted">Pumili ng bagong appointment date at oras. Makikita agad kung available ang schedule.</p><div class="form-grid"><label class="wide">Appointment date<input name="date" type="hidden" value="'+esc(String(v.appointment_date).slice(0,10))+'" required></label><label class="wide">Available time<select name="time" required><option value="'+esc(String(v.appointment_time).slice(0,5))+'">'+esc(timeLabel(v.appointment_time))+'</option></select></label></div><div class="modal-actions"><button class="button primary" type="submit" disabled>Save schedule</button></div><p class="availability-message" data-reschedule-notice>Checking availability…</p><p class="form-error"></p></form>';
  document.body.append(back);var form=back.querySelector("form"),dateField=form.querySelector('[name="date"]'),timeField=form.querySelector('[name="time"]'),dateLabel=dateField.closest("label"),timeLabelWrap=timeField.closest("label"),save=form.querySelector('button[type="submit"]'),notice=form.querySelector("[data-reschedule-notice]"),ready=false;
  back.querySelector(".modal-close").onclick=function(){back.remove();};dateLabel.classList.add("appointment-first-field","wide");timeLabelWrap.classList.add("appointment-first-field","wide");attachAvailabilityCalendar(dateField,dateLabel,String(v.appointment_date).slice(0,10));
  async function refreshAvailability(){if(!dateField.value)return;ready=false;save.disabled=true;timeField.disabled=true;try{var info=await api("/api/appointments/availability");setTimeOptions(timeField,info);var booked=await api("/api/appointments/by-date?date="+encodeURIComponent(dateField.value)),taken=booked.filter(function(x){return Number(x.id)!==Number(id);}).map(function(x){return String(x.appointment_time).slice(0,5);}),weekday=new Date(dateField.value+"T00:00:00").getDay(),open=info.workingDays.includes(weekday);Array.from(timeField.options).forEach(function(o){var isTaken=taken.includes(o.value),minute=Number(o.value.slice(0,2))*60+Number(o.value.slice(3,5)),start=Number(info.startTime.slice(0,2))*60+Number(info.startTime.slice(3,5)),end=Number(info.endTime.slice(0,2))*60+Number(info.endTime.slice(3,5)),closed=!open||minute<start||minute>=end||(minute-start)%info.slotMinutes!==0;o.disabled=closed||isTaken;o.classList.toggle("slot-taken",isTaken);o.textContent=o.textContent.replace(/ · (Taken|Closed|Available)$/,'')+(isTaken?' · Taken':closed?' · Closed':' · Available');});if(timeField.selectedOptions[0]?.disabled)timeField.value=Array.from(timeField.options).find(function(o){return !o.disabled;})?.value||"";timeField.disabled=false;var selected=timeField.selectedOptions[0],available=!!selected&&!selected.disabled,hasSlots=Array.from(timeField.options).some(function(o){return !o.disabled;});ready=available;save.disabled=!available;notice.textContent=available?"🟢 Available: "+shortDate(dateField.value)+" · "+timeLabel(selected.value):hasSlots?"Pumili ng available na oras.":"🔴 Walang available na oras sa petsang ito.";notice.classList.toggle("availability-error",!hasSlots);}catch(err){timeField.disabled=false;notice.textContent=err.message;notice.classList.add("availability-error");}}
  dateField.addEventListener("change",refreshAvailability);timeField.addEventListener("change",refreshAvailability);dateField.dispatchEvent(new Event("change"));
  form.onsubmit=async function(e){e.preventDefault();if(!ready||!timeField.value||timeField.selectedOptions[0]?.disabled){notify("Pumili muna ng available na date at oras.");return;}save.disabled=true;try{await api("/api/appointments/"+id+"/reschedule",{method:"PATCH",body:JSON.stringify({appointmentDate:dateField.value,appointmentTime:timeField.value})});back.remove();await load(false);notify("Na-update ang appointment schedule.");}catch(err){form.querySelector(".form-error").textContent=err.message;save.disabled=false;}};
}
function overview() {
  var d = state.data,
    c = d.counts,
    q = d.queue,
    patient = state.user.role === "patient",
    live = d.liveQueue || {};
  var nextVisit =
    q.find(function (v) {
      return v.status === "Waiting" || v.status === "In exam";
    }) || q[0];
  var stats = patient ? "" : card(
        "TOTAL PATIENTS",
        c.patients,
        "Registered clinic records",
        "♙",
        "blue",
      ) +
      card(
        "WAITING VISITS",
        c.waiting,
        "Waiting today and upcoming",
        "◷",
        "amber",
      ) +
      card(
        "VISITS TODAY",
        c.today,
        "Appointments on the schedule",
        "▤",
        "purple",
      ) +
      card("LOW STOCK", c.low_stock, "Items need a quick check", "▧", "green");
  var action =
    !patient && state.user.role === "staff"
      ? '<button class="button primary" id="add-patient">＋ <span>New patient</span></button>'
      : "";
  var stock =
    d.inventory
      .filter(function (i) {
        return +i.stock <= +i.reorder_level;
      })
      .slice(0, 3)
      .map(function (i) {
        var out=+i.stock===0;
        return (
          '<div class="stock-row '+(out?'stock-out':'')+'"><span class="stock-symbol">'+(out?'⚠':'◌')+'</span><span><strong>' +
          esc(i.item_name) +
          "</strong><small>" +
          (out?'OUT OF STOCK · ':'LOW STOCK · ')+esc(i.category) +
          '</small></span><span class="stock-count low">' +
          i.stock +
          " " +
          esc(i.unit) +
          "</span></div>"
        );
      })
      .join("") || '<p class="muted">All items are stocked well.</p>';
  if (patient)
    return heading("My visit records", "Appointment dates, doctor notes, exam results, prescriptions, and follow-ups.", '<button class="button primary" id="add-appointment">＋ <span>Schedule a visit</span></button>') + patientVisitRecords();
  return (
    heading(
      patient
        ? "Your clinic at a glance"
        : "Good morning, " + esc(state.user.name.split(" ")[0]) + ".",
      "Here’s what’s happening at the clinic today.",
      action,
    ) +
    (patient ? "" : '<section class="stat-grid">' + stats + "</section>") +
    (state.user.role === "staff" ? clinicHoursPanel() : "") +
    patientAnalyticsPanel() +
    '<section class="content-grid"><article class="panel queue-panel"><div class="panel-heading"><div><div class="panel-title">' +
    (patient ? "Your visits" : "Appointments") +
    '</div><div class="panel-subtitle">' +
    (patient
      ? "Your appointment status"
      : "Today and upcoming · " + q.length + " scheduled visits") +
    '</div></div><button class="text-button" data-page="queue">View all →</button></div><div class="table-wrap"><table><thead><tr><th>Queue</th><th>Patient</th><th>Date / time</th><th>Status</th><th>Quick actions</th></tr></thead><tbody>' +
    rows(q, !patient) +
    '</tbody></table></div></article><aside class="side-stack"><article class="panel welcome-panel"><div class="welcome-art">✳　 ◎　 ⌁</div><p class="eyebrow">TODAY AT THE CLINIC</p><h3>' +
    q.filter(function (v) {
      return v.status === "Done";
    }).length +
    ' visits completed</h3><p class="muted">A steady pace makes a better visit for everyone.</p><div class="progress-track"><span style="width:' +
    (q.length
      ? Math.round(
          (q.filter(function (v) {
            return v.status === "Done";
          }).length /
            q.length) *
            100,
        )
      : 0) +
    '%"></span></div><small>' +
    q.filter(function (v) {
      return v.status === "Done";
    }).length +
    " of " +
    q.length +
    " appointments done</small></article>" +
    (patient
      ? ""
      : '<article class="panel stock-panel"><div class="panel-heading"><div><div class="panel-title">Stock watch</div><div class="panel-subtitle">Items to keep an eye on</div></div><button class="text-button" data-page="inventory">See all →</button></div>' +
        stock +
        "</article>") +
    "</aside></section>"
  );
}
function patientAnalyticsPanel(){
  var month=state.patientChartMonth||dateInput(0).slice(0,7),parts=month.split("-"),year=Number(parts[0]),monthNumber=Number(parts[1]),days=new Date(year,monthNumber,0).getDate(),values=state.patientChartData||[],map={};values.forEach(function(v){map[String(v.date).slice(8,10)]=Number(v.total)||0;});
  var width=760,height=240,left=44,right=18,top=16,bottom=34,plotW=width-left-right,plotH=height-top-bottom,max=Math.max(1,...Array.from({length:days},function(_,i){return map[String(i+1).padStart(2,"0")]||0;})),points=[];
  for(var day=1;day<=days;day++){var x=left+(days===1?0:(day-1)*plotW/(days-1)),y=top+plotH-(map[String(day).padStart(2,"0")]||0)*plotH/max;points.push({day:day,x:x,y:y,value:map[String(day).padStart(2,"0")]||0});}
  var grid="";for(var g=0;g<=4;g++){var gy=top+plotH*g/4,label=Math.round(max*(4-g)/4);grid+='<line x1="'+left+'" y1="'+gy+'" x2="'+(width-right)+'" y2="'+gy+'" class="chart-gridline"/><text x="'+(left-10)+'" y="'+(gy+4)+'" text-anchor="end" class="chart-axis-label">'+label+'</text>';}
  var xLabels=points.filter(function(p){return p.day===1||p.day%5===0||p.day===days;}).map(function(p){return '<text x="'+p.x+'" y="'+(height-9)+'" text-anchor="middle" class="chart-axis-label">'+p.day+'</text>';}).join(""),path=points.map(function(p,i){return (i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1);}).join(" "),dots=points.map(function(p){return '<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="3.1" class="chart-point"><title>'+p.day+" · "+p.value+' patients</title></circle>';}).join(""),total=values.reduce(function(sum,v){return sum+(Number(v.total)||0);},0),title=new Date(year,monthNumber-1,1).toLocaleDateString("en-PH",{month:"long",year:"numeric"});
  var area=path+" L"+points[points.length-1].x.toFixed(1)+" "+(top+plotH)+" L"+points[0].x.toFixed(1)+" "+(top+plotH)+" Z";
  return '<section class="panel patient-line-chart"><div class="panel-heading"><div><div class="panel-title">Patient registrations</div><div class="panel-subtitle">Daily new patients · '+esc(title)+' · <strong>'+total+' total</strong></div></div><div class="chart-filter-controls"><label class="chart-month-filter">Month<select data-patient-chart-month>'+monthSelectOptions(monthNumber)+'</select></label><label class="chart-month-filter">Year<input type="number" min="2000" max="2100" step="1" data-patient-chart-year value="'+year+'"></label></div></div><div class="line-chart-wrap"><svg class="patient-chart-svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Daily new patient registrations for '+esc(title)+'"><defs><linearGradient id="patient-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#4caa91" stop-opacity=".25"/><stop offset="100%" stop-color="#4caa91" stop-opacity="0"/></linearGradient></defs>'+grid+xLabels+'<path d="'+area+'" class="chart-area"/><path d="'+path+'" class="chart-line"/>'+dots+'</svg></div></section>';
}
function monthSelectOptions(selected){return Array.from({length:12},function(_,i){var n=i+1;return '<option value="'+n+'" '+(n===Number(selected)?'selected':'')+'>'+new Date(2026,i,1).toLocaleDateString('en-PH',{month:'long'})+'</option>';}).join('');}
function loadMoreMarkup(kind,shown,total,unit){return shown<total?'<div class="load-more-wrap"><span>Showing '+shown+' of '+total+(unit?' '+unit:'')+'</span><button type="button" class="button secondary" data-load-more="'+kind+'">Load 10 more</button></div>':'';}
function patientsPage() {
  var list = state.data.patients.filter(function (p) {
    return (p.full_name + " " + p.patient_no + " " + p.phone)
      .toLowerCase()
      .includes(state.search.toLowerCase());
  });
  var shown=list.slice(0,state.listVisible.patients||10);
  return (
    heading(
      "Patient records",
      "A clear, searchable home for every patient.",
      '<button class="button primary" id="add-patient">＋ <span>New patient</span></button>',
    ) +
    '<section class="panel directory"><div class="panel-heading"><div><div class="panel-title">All patients <span class="count-badge">' +
    list.length +
    '</span></div><div class="panel-subtitle">Patient details for this clinic</div></div><label class="searchbox">⌕ <input id="search" placeholder="Search name, ID or phone" value="' +
    esc(state.search) +
    '"></label></div><div class="table-wrap"><table><thead><tr><th>Patient</th><th>Patient ID</th><th>Age</th><th>Phone</th><th>Visit note</th></tr></thead><tbody>' +
    shown
      .map(function (p) {
        return (
          '<tr><td><div class="person-cell"><span class="avatar table-avatar">' +
          initials(p.full_name) +
          "</span><strong>" +
          esc(p.full_name) +
          "</strong></div></td><td>" +
          esc(p.patient_no) +
          "</td><td>" +
          p.age +
          "</td><td>" +
          esc(p.phone || "—") +
          "</td><td>" +
          esc(p.concern || "—") +
          "</td></tr>"
        );
      })
      .join("") +
    (shown.length?"":'<tr><td colspan="5" class="empty-cell">No patients found.</td></tr>') +
    "</tbody></table></div></section>" + loadMoreMarkup("patients",shown.length,list.length)
  );
}
function appointmentTabs() {
  return (
    '<nav class="appointment-tabs" aria-label="Appointment views">' +
    [
      ["list", "List"],
      ["calendar", "Calendar"],
      ["history", "History"],
    ]
      .map(function (v) {
        return (
          '<button type="button" class="appointment-tab ' +
          (state.appointmentView === v[0] ? "active" : "") +
          '" data-appointment-view="' +
          v[0] +
          '">' +
          v[1] +
          "</button>"
        );
      })
      .join("") +
    "</nav>"
  );
}
function appointmentDateTable(list, withActions, withDate) {
  var columns = 5 + (withActions ? 1 : 0) + (withDate ? 1 : 0);
  var body = list.length
    ? list
        .map(function (v) {
          return (
            '<tr><td><span class="queue-number">' +
            ("0" + v.queue_number).slice(-2) +
            '</span></td><td><div class="person-cell"><span class="avatar table-avatar">' +
            initials(v.full_name) +
            "</span><span><strong>" +
            esc(v.full_name) +
            "</strong><small>" +
            esc(v.patient_no) +
            "</small></span></div></td>" +
            (withDate ? "<td>" + shortDate(v.appointment_date) + "</td>" : "") +
            "<td>" +
            String(v.appointment_time).slice(0, 5) +
            "</td><td>" +
            esc(v.reason || "—") +
            "</td><td>" +
            pill(v.status) +
            "</td>" +
            (withActions
              ? '<td><button type="button" class="text-button" data-appointment-status="' +
                v.id +
                '">Update status</button></td>'
              : "") +
            "</tr>"
          );
        })
        .join("")
    : '<tr><td colspan="' +
      columns +
      '" class="empty-cell">No appointments in this date range.</td></tr>';
  return (
    '<div class="table-wrap"><table><thead><tr><th>Queue</th><th>Patient</th>' +
    (withDate ? "<th>Date</th>" : "") +
    "<th>Time</th><th>Reason</th><th>Status</th>" +
    (withActions ? "<th>Action</th>" : "") +
    "</tr></thead><tbody>" +
    body +
    "</tbody></table></div>"
  );
}
function calendarView() {
  var parts = state.calendarMonth.split("-").map(Number),
    year = parts[0],
    month = parts[1],
    first = new Date(year, month - 1, 1),
    days = new Date(year, month, 0).getDate(),
    offset = first.getDay(),
    totals = {};
  (state.calendarData || []).forEach(function (v) {
    totals[v.date] = v.total;
  });
  var cells = "";
  for (var i = 0; i < offset; i++)
    cells += '<span class="calendar-blank"></span>';
  for (var day = 1; day <= days; day++) {
    var value =
        year + "-" + ("0" + month).slice(-2) + "-" + ("0" + day).slice(-2),
      count = totals[value] || 0;
    cells +=
      '<button type="button" class="calendar-day ' +
      (value === state.selectedAppointmentDate ? "selected" : "") +
      '" data-calendar-date="' +
      value +
      '"><strong>' +
      day +
      "</strong><small>" +
      (count ? count + " visit" + (count === 1 ? "" : "s") + " · 🔴" : "Available · 🟢") +
      "</small></button>";
  }
  var title = first.toLocaleDateString("en-PH", {
    month: "long",
    year: "numeric",
  });
  return (
    '<section class="panel calendar-panel"><div class="panel-heading"><div><div class="panel-title">' +
    title +
    '</div><div class="panel-subtitle">Choose a date to see its appointments.</div></div><div class="calendar-controls"><button type="button" class="button secondary" data-calendar-shift="-1" aria-label="Previous month">‹</button><button type="button" class="button secondary" data-calendar-shift="1" aria-label="Next month">›</button></div></div><div class="calendar-grid calendar-weekdays">' +
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      .map(function (d) {
        return "<span>" + d + "</span>";
      })
      .join("") +
    '</div><div class="calendar-grid">' +
    cells +
    '</div><div class="calendar-legend"><span>🟢 Available</span><span>🔴 Booked</span></div></section>'
  );
}
function historyView() {
  return (
    '<section class="panel history-filter"><div class="panel-heading"><div><div class="panel-title">Appointment history by date range</div><div class="panel-subtitle">Choose a start and end date to see past appointments.</div></div><div class="history-controls"><label>From<input id="history-from" type="date" max="' +
    dateInput(-1) +
    '" value="' +
    esc(state.historyFrom) +
    '"></label><label>To<input id="history-to" type="date" max="' +
    dateInput(-1) +
    '" value="' +
    esc(state.historyTo) +
    '"></label><button type="button" class="button primary" id="load-history">View history</button></div></div><div class="history-results"><div class="panel-subtitle">' +
    (state.historyFrom && state.historyTo
      ? "Appointments from " +
        shortDate(state.historyFrom) +
        " to " +
        shortDate(state.historyTo)
      : "Choose a date range") +
    " · " +
    state.historyAppointments.length +
    " found</div>" +
    appointmentDateTable(state.historyAppointments, false, true) +
    "</div></section>"
  );
}
function queuePage() {
  var patient = state.user.role === "patient",
    title = patient ? "Your appointments" : "Appointments & queue",
    subtitle = patient
      ? "See the latest status for your clinic visits."
      : "Review appointments by list, calendar, or date history.",
    action = patient
      ? '<button class="button primary" id="add-appointment">＋ <span>Schedule a visit</span></button>'
      : state.user.role === "staff"
        ? '<button class="button primary" id="add-appointment">＋ <span>Schedule visit</span></button>'
        : "";
  if (!patient) {
    var content;
    if (state.appointmentView === "calendar") content = calendarView();
    else if (state.appointmentView === "history") content = historyView();
    else {
      var searchTerm=state.search.trim().toLowerCase(),queueList=state.data.queue.filter(function(v){return (!state.queueFilterDate||String(v.appointment_date).slice(0,10)===state.queueFilterDate)&&(!state.queueFilterTime||String(v.appointment_time).slice(0,5)===state.queueFilterTime)&&(!state.queueFilterStatus||v.status===state.queueFilterStatus)&&(!searchTerm||(String(v.full_name||"")+" "+String(v.patient_no||"")).toLowerCase().includes(searchTerm));}),queueGroups=groupQueueAppointments(queueList),shownGroups=queueGroups.slice(0,state.listVisible.queue||10),shownAppointments=shownGroups.reduce(function(count,g){return count+g.visits.length;},0);
      content =
        '<section class="panel directory"><div class="panel-heading"><div><div class="panel-title">Upcoming appointments & queue <span class="count-badge">' +
        queueList.length +
        '</span></div><div class="panel-subtitle">Showing '+shownAppointments+' appointments across '+shownGroups.length+' patient cards</div></div><div class="queue-filter-controls"><label class="queue-search-label">Patient<input id="search" type="search" placeholder="Name or patient ID" value="'+esc(state.search)+'"></label><label>Status<select data-queue-filter="status"><option value="">All statuses</option>'+["Waiting","In exam","Done","Cancelled"].map(function(s){return '<option value="'+s+'" '+(state.queueFilterStatus===s?'selected':'')+'>'+s+'</option>';}).join('')+'</select></label><label>Date<input type="date" data-queue-filter="date" value="'+esc(state.queueFilterDate)+'"></label><label>Time<input type="time" data-queue-filter="time" value="'+esc(state.queueFilterTime)+'"></label><button type="button" class="text-button" data-clear-queue-filter>Clear</button></div></div><div class="queue-patient-groups">'+(shownGroups.length?shownGroups.map(queuePatientCard).join(''):'<div class="queue-empty-state"><strong>No appointments match these filters</strong><small>Try clearing a filter or searching another patient.</small></div>')+'</div></section>'+loadMoreMarkup("queue",shownGroups.length,queueGroups.length,"patients");
    }
    return heading(title, subtitle, action) + appointmentTabs() + content;
  }
  var notes = patientNoteCards(state.consultations||[],state.data.visitHistory||state.data.queue||[]);
  return (
    heading(title, subtitle, action) +
    patientLiveQueuePanel() +
    notes +
    '<div class="info-banner">ⓘ <p>Queue status is for clinic coordination and does not replace medical advice.</p></div>'
  );
}
function patientAppointmentCards(visits){
  var cards=visits.length?visits.map(function(v){return '<article class="patient-visit-card"><div class="patient-visit-card-head"><div><span class="visit-card-kicker">CLINIC VISIT</span><h3>Appointment</h3></div>'+pill(v.status)+'</div><div class="patient-visit-card-main">'+queueTicket(v.queue_number,v.appointment_date,v.appointment_time)+'<div class="visit-card-reason"><small>SESSION</small><strong>'+esc(v.reason||"Eye check-up")+'</strong></div></div></article>';}).join(""):'<div class="patient-empty-card"><span class="patient-empty-icon">◷</span><strong>Wala pang nakaiskedyul na visit</strong><p>Kapag nakapag-book ka na, makikita rito ang petsa, oras, queue number, at status.</p></div>';
  return '<section class="patient-cards-section"><div class="patient-section-heading"><div><h2>My visits</h2><p>Appointment schedule and live status</p></div><span class="records-count">'+visits.length+' '+(visits.length===1?'visit':'visits')+'</span></div><div class="patient-visit-grid">'+cards+'</div></section>';
}
function patientNoteCards(notes,visits){
  var byId={};
  visits.forEach(function(v){byId[String(v.id)]={visit:v,note:v.consultation_id?v:null};});
  notes.forEach(function(n){var key=String(n.appointment_id),entry=byId[key];if(entry)entry.note=n;else byId[key]={visit:{id:n.appointment_id,appointment_date:n.appointment_date,appointment_time:n.appointment_time,status:n.status,reason:n.reason,queue_number:n.queue_number},note:n};});
  var entries=Object.keys(byId).map(function(key){return byId[key];}).sort(function(a,b){var ad=String(a.visit.appointment_date||a.note?.created_at||"").slice(0,10),bd=String(b.visit.appointment_date||b.note?.created_at||"").slice(0,10);if(ad!==bd)return bd.localeCompare(ad);var at=String(a.visit.appointment_time||""),bt=String(b.visit.appointment_time||"");if(at!==bt)return bt.localeCompare(at);return Number(b.visit.id||b.note?.appointment_id||0)-Number(a.visit.id||a.note?.appointment_id||0);});
  var cards=entries.length?entries.map(function(entry){var v=entry.visit||{},n=entry.note,follow=n?((n.followup_date?shortDate(n.followup_date):"")+(n.followup_time?" · "+timeLabel(n.followup_time):"")):"",date=v.appointment_date?shortDate(v.appointment_date):n?shortDate(n.created_at):"Visit",ticket=v.queue_number?queueTicket(v.queue_number,v.appointment_date,v.appointment_time):"";return '<article class="patient-note-card timeline-entry"><div class="patient-visit-card-head"><div><span class="visit-card-kicker">'+(n?'DOCTOR UPDATE':'APPOINTMENT SCHEDULE')+'</span><h3>'+esc(date)+'</h3></div><div class="timeline-badges">'+(v.status?pill(v.status):'<span class="status done"><i></i>Recorded</span>')+(v.rescheduled_at?'<span class="status rescheduled"><i></i>Rescheduled</span>':'')+'</div></div>'+(ticket||v.reason?'<div class="timeline-visit-meta">'+ticket+(v.reason?'<span><small>SESSION</small><strong>'+esc(v.reason)+'</strong></span>':"")+'</div>':"")+(n?'<div class="patient-note-fields"><div><small>DOCTOR NOTE</small><p>'+esc(n.diagnosis||"—")+'</p></div><div><small>EXAM RESULTS</small><p>'+esc(n.exam_notes||"—")+'</p></div><div><small>PRESCRIPTION</small><p>'+esc(n.prescription||"—")+'</p></div><div><small>FOLLOW-UP</small><p>'+esc(follow||"Not scheduled")+'</p></div></div>':'<div class="timeline-pending"><span>◷</span><p>Appointment schedule from the clinic. Doctor notes, exam results, prescription, and follow-up will appear here after your visit.</p></div>')+'</article>';}).join(""):'<div class="patient-empty-card notes-empty"><span class="patient-empty-icon">✳</span><strong>Wala pang appointment o visit records</strong><p>Makikita rito ang mga request mong appointment at notes ng doctor.</p></div>';
  return '<section class="patient-cards-section patient-timeline-section"><div class="patient-section-heading"><div><h2>Visit history & notes</h2><p>Appointments and doctor records · rescheduled visits are marked</p></div><span class="records-count">'+entries.length+' '+(entries.length===1?'record':'records')+'</span></div><div class="patient-timeline">'+cards+'</div></section>';
}
function patientVisitRecords() {
  var notes = state.consultations || [];
  var visits = state.data.visitHistory || state.data.queue || [];
  return patientNoteCards(notes,visits);
}
function clinicHoursPanel() {
  var a=state.availability||{workingDays:[1,2,3,4,5],startTime:"08:30",endTime:"16:00",slotMinutes:30},days=[[1,"Mon"],[2,"Tue"],[3,"Wed"],[4,"Thu"],[5,"Fri"],[6,"Sat"],[0,"Sun"]];
  return '<form class="panel clinic-hours" data-clinic-hours><div class="panel-heading"><div><div class="panel-title">Clinic appointment hours</div><div class="panel-subtitle">Set the days and times patients can book with the doctor.</div></div><button class="button primary" type="submit">Save hours</button></div><div class="clinic-hours-fields"><div class="clinic-days">'+days.map(function(d){return '<label><input type="checkbox" name="workingDays" value="'+d[0]+'" '+(a.workingDays.includes(d[0])?'checked':'')+'>'+d[1]+'</label>'}).join('')+'</div><label>Opens<input name="startTime" type="time" value="'+esc(a.startTime)+'" required></label><label>Closes<input name="endTime" type="time" value="'+esc(a.endTime)+'" required></label><label>Minutes per visit<select name="slotMinutes">'+[15,20,30,45,60].map(function(n){return '<option value="'+n+'" '+(n===Number(a.slotMinutes)?'selected':'')+'>'+n+'</option>'}).join('')+'</select></label></div></form>';
}
async function fetchAppointmentsForDate(date) {
  state.selectedAppointmentDate = date;
  try {
    state.selectedAppointments = await api(
      "/api/appointments/by-date?date=" + encodeURIComponent(date),
    );
  } catch (error) {
    state.selectedAppointments = [];
    notify(error.message);
  }
}
async function fetchCalendar() {
  try {
    state.calendarData = await api(
      "/api/appointments/calendar?month=" +
        encodeURIComponent(state.calendarMonth),
    );
    if (!state.selectedAppointmentDate.startsWith(state.calendarMonth))
      state.selectedAppointmentDate = state.calendarMonth + "-01";
    await fetchAppointmentsForDate(state.selectedAppointmentDate);
  } catch (error) {
    state.calendarData = [];
    state.selectedAppointments = [];
    notify(error.message);
  }
}
async function fetchHistory(from, to) {
  if (!from || !to) {
    notify("Choose both dates.");
    return;
  }
  if (from > to) {
    notify("The start date must be on or before the end date.");
    return;
  }
  if (to >= dateInput(0)) {
    notify("History dates must be before today.");
    return;
  }
  state.historyFrom = from;
  state.historyTo = to;
  try {
    state.historyAppointments = await api(
      "/api/appointments/history?from=" +
        encodeURIComponent(from) +
        "&to=" +
        encodeURIComponent(to),
    );
  } catch (error) {
    state.historyAppointments = [];
    notify(error.message);
  }
}
function showAppointmentDateModal() {
  var back = document.createElement("div");
  back.className = "modal-backdrop appointment-date-backdrop";
  back.innerHTML =
    '<section class="modal-card appointment-date-modal" role="dialog" aria-modal="true" aria-label="Appointments for ' +
    esc(shortDate(state.selectedAppointmentDate)) +
    '"><button type="button" class="modal-close" aria-label="Close">×</button><p class="eyebrow">APPOINTMENTS BY DATE</p><h2>' +
    esc(shortDate(state.selectedAppointmentDate)) +
    '</h2><p class="muted">' +
    state.selectedAppointments.length +
    " appointment" +
    (state.selectedAppointments.length === 1 ? "" : "s") +
    " scheduled.</p>" +
    appointmentDateTable(
      state.selectedAppointments,
      state.user.role === "staff" &&
        state.selectedAppointmentDate >= dateInput(0),
    ) +
    "</section>";
  document.body.append(back);
  back.querySelector(".modal-close").onclick = function () {
    back.remove();
  };
  back.onclick = function (event) {
    if (event.target === back) back.remove();
  };
}
function openAppointmentStatusModal(id) {
  var visit = state.selectedAppointments.find(function (v) {
    return String(v.id) === String(id);
  });
  if (!visit) return;
  var back = document.createElement("div");
  back.className = "modal-backdrop appointment-status-backdrop";
  back.innerHTML =
    '<form class="modal-card appointment-status-modal" role="dialog" aria-modal="true"><button type="button" class="modal-close" aria-label="Close">×</button><p class="eyebrow">APPOINTMENT STATUS</p><h2>Update status</h2><p class="muted">' +
    esc(visit.full_name) +
    " · " +
    esc(shortDate(state.selectedAppointmentDate)) +
    " · " +
    esc(String(visit.appointment_time).slice(0, 5)) +
    '</p><div class="form-grid"><label class="wide">Status<select name="status">' +
    ["Waiting", "In exam", "Done", "Reschedule", "Cancelled"]
      .map(function (status) {
        return (
          "<option " +
          (visit.status === status ? "selected" : "") +
          ">" +
          status +
          "</option>"
        );
      })
      .join("") +
    '</select></label></div><div class="modal-actions"><button type="button" class="button secondary cancel-status">Cancel</button><button class="button primary" type="submit">Save status</button></div><p class="form-error"></p></form>';
  document.body.append(back);
  back
    .querySelectorAll(".modal-close,.cancel-status")
    .forEach(function (button) {
      button.onclick = function () {
        back.remove();
      };
    });
  back.onclick = function (event) {
    if (event.target === back) back.remove();
  };
  back.onsubmit = async function (event) {
    event.preventDefault();
    try {
      await api("/api/appointments/" + visit.id + "/status", {
        method: "PATCH",
        body: JSON.stringify({
          status: new FormData(event.currentTarget).get("status"),
        }),
      });
      back.remove();
      var dateModal = document.querySelector(".appointment-date-backdrop");
      if (dateModal) dateModal.remove();
      await fetchCalendar();
      render();
      showAppointmentDateModal();
      notify("Appointment status updated.");
    } catch (error) {
      back.querySelector(".form-error").textContent = error.message;
    }
  };
}
document.addEventListener("click", async function (event) {
  var statusButton = event.target.closest("[data-appointment-status]");
  if (statusButton) {
    openAppointmentStatusModal(statusButton.dataset.appointmentStatus);
    return;
  }
  var tab = event.target.closest("[data-appointment-view]");
  if (tab) {
    state.appointmentView = tab.dataset.appointmentView;
    if (state.appointmentView === "calendar") await fetchCalendar();
    else if (state.appointmentView === "history")
      await fetchHistory(
        state.historyFrom || dateInput(-1),
        state.historyTo || dateInput(-1),
      );
    render();
    return;
  }
  var shift = event.target.closest("[data-calendar-shift]");
  if (shift) {
    var parts = state.calendarMonth.split("-").map(Number),
      month = new Date(
        parts[0],
        parts[1] - 1 + Number(shift.dataset.calendarShift),
        1,
      );
    state.calendarMonth =
      month.getFullYear() + "-" + ("0" + (month.getMonth() + 1)).slice(-2);
    state.selectedAppointmentDate = state.calendarMonth + "-01";
    await fetchCalendar();
    render();
    return;
  }
  var day = event.target.closest("[data-calendar-date]");
  if (day) {
    await fetchAppointmentsForDate(day.dataset.calendarDate);
    render();
    showAppointmentDateModal();
    return;
  }
  if (event.target.closest("#load-history")) {
    var from = document.querySelector("#history-from"),
      to = document.querySelector("#history-to");
    if (from && to) await fetchHistory(from.value, to.value);
    render();
  }
});
function inventoryPage() {
  var items = state.data.inventory;
  var staff = state.user.role === "staff";
  var reorderCount=items.filter(function(i){return +i.stock<=+i.reorder_level;}).length;
  return (
    heading(
      "Inventory",
      "A quick look at clinic supplies and low-stock items.",
      staff ? '<button class="button primary" id="add-inventory">＋ <span>Add item</span></button>' : "",
    ) +
    '<section class="stat-grid">' +
    card("ITEMS TRACKED", items.length, "Across clinic supplies", "▧", "blue") +
    card(
      "NEED REORDER",
      reorderCount,
      "At or below reorder level",
      "◷",
      "amber",
    ).replace('class="stat-card"','class="stat-card'+(reorderCount?' stock-alert-card':'')+'"') +
    card(
      "TOTAL UNITS",
      items.reduce(function (s, i) {
        return s + +i.stock;
      }, 0),
      "All quantities combined",
      "▤",
      "purple",
    ) +
    '</section><section class="panel directory"><div class="panel-heading"><div><div class="panel-title">Clinic supplies</div><div class="panel-subtitle">Stock levels are for demonstration</div></div></div><div class="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>In stock</th><th>Reorder level</th><th>Status</th>' +
    (staff ? "<th>Update</th>" : "") +
    "</tr></thead><tbody>" +
    items
      .map(function (i) {
        var status =
          +i.stock === 0
            ? "Out of stock"
            : +i.stock <= +i.reorder_level
              ? "Low stock"
              : "In stock";
        return (
          '<tr class="inventory-row ' + status.toLowerCase().replace(" ", "-") + '"><td><strong>' +
          esc(i.item_name) +
          "</strong></td><td>" +
          esc(i.category) +
          "</td><td>" +
          (staff
            ? '<input class="stock-input" data-qty="' +
              i.id +
              '" type="number" min="0" value="' +
              i.stock +
              '">'
            : i.stock) +
          " " +
          esc(i.unit) +
          "</td><td>" +
          i.reorder_level +
          " " +
          esc(i.unit) +
          "</td><td>" +
          pill(status) +
          "</td>" +
          (staff
            ? '<td><button class="text-button" data-save-stock="' +
              i.id +
              '">Save</button></td>'
            : "") +
          "</tr>"
        );
      })
      .join("") +
    (items.length ? "" : '<tr><td colspan="' + (staff ? "6" : "5") + '" class="muted">No inventory items yet. Add an item to start tracking supplies.</td></tr>') +
    "</tbody></table></div></section>"
  );
}
function paymentsPage() {
  var month=state.paymentMonth||dateInput(0).slice(0,7),parts=month.split('-'),list=state.paymentRecords||[];
  var body = list
    .map(function (p) {
      return (
        "<tr><td><strong>" +
        esc(p.full_name || state.user.name) +
        "</strong></td><td>" +
        money(p.amount) +
        "</td><td>" +
        esc(p.method) +
        "</td><td>" +
        new Date(p.paid_at).toLocaleDateString() +
        "</td></tr>"
      );
    })
    .join("");
  if (!body)
    body =
      '<tr><td colspan="4" class="empty-cell">No payment records yet.</td></tr>';
  return (
    heading(
      "Payments",
      "Recent clinic payments recorded in the demo.",
      '<button class="button primary" id="add-payment">＋ <span>Log payment</span></button>',
    ) +
    '<section class="panel directory"><div class="panel-heading"><div><div class="panel-title">Payments <span class="count-badge">' +
    list.length +
    '</span></div><div class="panel-subtitle">'+new Date(Number(parts[0]),Number(parts[1])-1,1).toLocaleDateString("en-PH",{month:"long",year:"numeric"})+' · matching payment records</div></div><div class="chart-filter-controls payment-filter-controls"><label class="chart-month-filter">Month<select data-payment-month>'+monthSelectOptions(Number(parts[1]))+'</select></label><label class="chart-month-filter">Year<input type="number" min="2000" max="2100" step="1" data-payment-year value="'+esc(parts[0])+'"></label></div></div><div class="table-wrap"><table><thead><tr><th>Patient</th><th>Amount</th><th>Method</th><th>Date</th></tr></thead><tbody>' +
    body +
    '</tbody></table></div><div class="payments-total"><span>Total recorded payments</span><strong>' +
    money(state.paymentMonthTotal || 0) +
    "</strong></div></section>"
  );
}
async function fetchPaymentMonth(month){var result=await api("/api/payments?month="+encodeURIComponent(month));state.paymentRecords=result.payments||[];state.paymentMonthTotal=Number(result.total)||0;state.paymentMonth=month;}
function accountsPage() {
  var q = state.search.toLowerCase(),
    list = (state.accounts || []).filter(function (x) {
      return (x.full_name + " " + x.patient_no + " " + (x.login_email || ""))
        .toLowerCase()
        .includes(q);
    });
  var shown=list.slice(0,state.listVisible.accounts||10);
  return (
    heading(
      "Patient accounts",
      "Edit patient names or reset a linked patient login.",
    ) +
    '<section class="panel directory"><div class="panel-heading"><div><div class="panel-title">All patients <span class="count-badge">' +
    list.length +
    '</span></div><div class="panel-subtitle">Patient names and login access</div></div><input id="search" class="search-input" placeholder="Search patients..." value="' +
    esc(state.search) +
    '"></div><div class="table-wrap"><table><thead><tr><th>Patient</th><th>Patient ID</th><th>Login</th><th>Action</th></tr></thead><tbody>' +
    (list.length
      ? shown
          .map(function (x) {
            return (
              "<tr><td><strong>" +
              esc(x.full_name) +
              '</strong><small class="account-phone">' +
              esc(x.phone || "") +
              "</small></td><td>" +
              esc(x.patient_no) +
              "</td><td>" +
              esc(x.login_email || "No account") +
              '</td><td><button class="text-button" data-edit-account="' +
              x.id +
              '">Edit</button></td></tr>'
            );
          })
          .join("")
      : '<tr><td colspan="4" class="empty-cell">No patients found.</td></tr>') +
    "</tbody></table></div></section>" + loadMoreMarkup("accounts",shown.length,list.length)
  );
}
function accountModal(id) {
  var x = (state.accounts || []).find(function (a) {
    return String(a.id) === String(id);
  });
  if (!x) return;
  var back = document.createElement("div");
  back.className = "modal-backdrop";
  back.innerHTML =
    '<form class="modal-card"><button type="button" class="modal-close">×</button><p class="eyebrow">PATIENT ACCOUNT</p><h2>Edit patient</h2><p class="muted">Update the name or reset the linked login password.</p><div class="form-grid"><label class="wide">Full name<input name="fullName" value="' +
    esc(x.full_name) +
    '" required minlength="2"></label>' +
    (x.has_account
      ? '<label class="wide">New password<input name="newPassword" type="password" minlength="8" autocomplete="new-password"><small>Leave blank to keep the current password.</small></label>'
      : '<label class="wide">Patient login email<input name="accountEmail" type="email" value="'+esc(x.email||'')+'" required></label><label class="wide">Temporary password<input name="newPassword" type="password" minlength="8" maxlength="128" required autocomplete="new-password"><small>Share this password securely with the patient.</small></label>') +
    '</div><div class="modal-actions"><button type="button" class="button secondary cancel">Cancel</button><button class="button primary">Save</button></div><p class="form-error"></p></form>';
  document.body.append(back);
  bindAiIntake(back.querySelector("form"));
  back.querySelectorAll(".modal-close,.cancel").forEach(function (b) {
    b.onclick = function () {
      back.remove();
    };
  });
  back.onsubmit = async function (e) {
    e.preventDefault();
    var f = new FormData(e.currentTarget);
    try {
      await api("/api/accounts/" + x.id, {
        method: x.has_account ? "PATCH" : "POST",
        body: JSON.stringify(x.has_account
          ? { fullName: f.get("fullName"), newPassword: f.get("newPassword") }
          : { fullName: f.get("fullName"), email: f.get("accountEmail"), password: f.get("newPassword") }),
      });
      back.remove();
      await load(false);
      notify(x.has_account ? "Patient account updated." : "Patient login account created.");
    } catch (err) {
      back.querySelector(".form-error").textContent = err.message;
    }
  };
}
function profileModal() {
  var back = document.createElement("div");
  back.className = "modal-backdrop";
  var photo = state.user.profileImage || "";
  back.innerHTML =
    '<form class="modal-card profile-modal"><button type="button" class="modal-close">×</button><p class="eyebrow">YOUR ACCOUNT</p><h2>View profile</h2><p class="muted">Update your name, profile photo, or password.</p><div class="profile-photo-row"><img class="profile-preview" src="' +
    (photo || "/logo.jpg") +
    '" alt="Profile preview"><label>Profile photo<input id="profile-file" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPG, WEBP · under 1 MB</small></label></div><div class="form-grid"><label class="wide">Full name<input name="fullName" value="' +
    esc(state.user.name) +
    '" required minlength="2"></label><label class="wide">Current password<input name="currentPassword" type="password" autocomplete="current-password"><small>Required only when changing your password.</small></label><label>New password<input name="newPassword" type="password" minlength="8" autocomplete="new-password"></label><label>Confirm new password<input name="confirmPassword" type="password" minlength="8" autocomplete="new-password"></label></div><div class="modal-actions"><button type="button" class="button secondary cancel">Cancel</button><button class="button primary">Save changes</button></div><p class="form-error"></p></form>';
  document.body.append(back);
  back.querySelectorAll(".modal-close,.cancel").forEach(function (b) {
    b.onclick = function () {
      back.remove();
    };
  });
  back.querySelector("#profile-file").onchange = function () {
    var f = this.files[0];
    if (!f) return;
    if (f.size > 1024 * 1024) {
      back.querySelector(".form-error").textContent =
        "Choose an image under 1 MB.";
      this.value = "";
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      photo = reader.result;
      back.querySelector(".profile-preview").src = photo;
    };
    reader.readAsDataURL(f);
  };
  back.onsubmit = async function (e) {
    e.preventDefault();
    var f = new FormData(e.currentTarget),
      np = String(f.get("newPassword") || "");
    if (np !== String(f.get("confirmPassword") || "")) {
      back.querySelector(".form-error").textContent =
        "New passwords do not match.";
      return;
    }
    try {
      state.user = await api("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: f.get("fullName"),
          currentPassword: f.get("currentPassword"),
          newPassword: np,
          profileImage: photo,
        }),
      });
      back.remove();
      await load(false);
      notify("Profile updated.");
    } catch (err) {
      back.querySelector(".form-error").textContent = err.message;
    }
  };
}
function render() {
  if (!state.user) {
    login();
    return;
  }
  var content =
    state.page === "accounts"
      ? accountsPage()
      : state.page === "patients"
        ? patientsPage()
        : state.page === "queue"
          ? queuePage()
          : state.page === "inventory"
            ? inventoryPage()
            : state.page === "payments"
              ? paymentsPage()
              : overview();
  shell(content);
  document.querySelectorAll("[data-page]").forEach(function (b) {
    b.onclick = async function () {
      state.page = b.dataset.page;
      state.search = "";
      if(state.page==="payments"&&state.user.role==="staff"){try{await fetchPaymentMonth(state.paymentMonth||dateInput(0).slice(0,7));}catch(e){notify(e.message);}}
      render();
    };
  });
  document.querySelectorAll("#add-patient").forEach(function (b) {
    b.onclick = patientModal;
  });
  var ap = document.querySelector("#add-appointment");
  if (ap) ap.onclick = appointmentModal;
  var pay = document.querySelector("#add-payment");
  if (pay) pay.onclick = paymentModal;
  var inv = document.querySelector("#add-inventory");
  if (inv) inv.onclick = inventoryModal;
  document.querySelectorAll("[data-edit-account]").forEach(function (b) {
    b.onclick = function () {
      accountModal(b.dataset.editAccount);
    };
  });
  document.querySelectorAll("[data-save-stock]").forEach(function (b) {
    b.onclick = async function () {
      var input = Array.from(document.querySelectorAll("[data-qty]")).find(
        function (x) {
          return x.dataset.qty === b.dataset.saveStock;
        },
      );
      try {
        await api("/api/inventory/" + b.dataset.saveStock, {
          method: "PATCH",
          body: JSON.stringify({ stock: input.value }),
        });
        await load(false);
        notify("Stock updated.");
      } catch (e) {
        notify(e.message);
      }
    };
  });
  var hoursForm=document.querySelector("[data-clinic-hours]");
  if(hoursForm)hoursForm.onsubmit=async function(e){e.preventDefault();var f=new FormData(hoursForm);try{await api("/api/appointments/availability",{method:"PUT",body:JSON.stringify({workingDays:f.getAll("workingDays"),startTime:f.get("startTime"),endTime:f.get("endTime"),slotMinutes:f.get("slotMinutes")})});state.availability=await api("/api/appointments/availability");render();notify("Na-save ang clinic appointment hours.")}catch(err){notify(err.message)}};
  var search = document.querySelector("#search");
  if (search)
    search.oninput = function () {
      state.search = search.value;
      if(state.listVisible[state.page]!=null)state.listVisible[state.page]=10;
      var pos = search.selectionStart;
      render();
      var n = document.querySelector("#search");
      n.focus();
      n.setSelectionRange(pos, pos);
    };
  document.querySelectorAll("[data-load-more]").forEach(function(b){b.onclick=function(){var key=b.dataset.loadMore;state.listVisible[key]=(state.listVisible[key]||10)+10;render();};});
  document.querySelectorAll("[data-queue-filter]").forEach(function(input){input.onchange=function(){if(input.dataset.queueFilter==="date")state.queueFilterDate=input.value;else if(input.dataset.queueFilter==="time")state.queueFilterTime=input.value;else state.queueFilterStatus=input.value;state.listVisible.queue=10;render();};});
  var clearQueueFilters=document.querySelector("[data-clear-queue-filter]");if(clearQueueFilters)clearQueueFilters.onclick=function(){state.queueFilterDate="";state.queueFilterTime="";state.queueFilterStatus="";state.search="";state.listVisible.queue=10;render();};
  var chartMonth=document.querySelector("[data-patient-chart-month]"),chartYear=document.querySelector("[data-patient-chart-year]");async function updatePatientChart(){var year=Number(chartYear&&chartYear.value),month=Number(chartMonth&&chartMonth.value);if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(month)||month<1||month>12){notify("Enter a valid month and year.");return;}state.patientChartMonth=year+"-"+("0"+month).slice(-2);try{state.patientChartData=await api("/api/analytics/patients?month="+encodeURIComponent(state.patientChartMonth));render();}catch(e){notify(e.message);}}if(chartMonth)chartMonth.onchange=updatePatientChart;if(chartYear)chartYear.onchange=updatePatientChart;
  var paymentMonth=document.querySelector("[data-payment-month]"),paymentYear=document.querySelector("[data-payment-year]");async function updatePayments(){var year=Number(paymentYear&&paymentYear.value),month=Number(paymentMonth&&paymentMonth.value);if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(month)||month<1||month>12){notify("Enter a valid month and year.");return;}try{await fetchPaymentMonth(year+"-"+("0"+month).slice(-2));render();}catch(e){notify(e.message);}}if(paymentMonth)paymentMonth.onchange=updatePayments;if(paymentYear)paymentYear.onchange=updatePayments;
  document.querySelectorAll("[data-start-exam]").forEach(function(b){b.onclick=async function(){b.disabled=true;try{await api("/api/appointments/"+b.dataset.startExam+"/status",{method:"PATCH",body:JSON.stringify({status:"In exam"})});await load(false);notify("Exam started.");}catch(e){notify(e.message);b.disabled=false;}};});
  document.querySelectorAll("[data-quick-status]").forEach(function(b){b.onclick=async function(){var next=b.dataset.nextStatus;if(next==="Cancelled"&&!window.confirm("Sigurado ka bang kakanselahin ang appointment na ito?"))return;b.disabled=true;try{await api("/api/appointments/"+b.dataset.quickStatus+"/status",{method:"PATCH",body:JSON.stringify({status:next})});await load(false);notify(next==="In exam"?"Patient checked in.":next==="Cancelled"?"Appointment cancelled.":"Check-in undone.");}catch(e){notify(e.message);b.disabled=false;}};});
  document.querySelectorAll(".consultation-btn").forEach(function (b) {
    b.onclick = function () {
      consultationModal(b.dataset.consult);
    };
  });
  document.querySelectorAll("[data-reschedule]").forEach(function (b) { b.onclick=function(){rescheduleAppointment(b.dataset.reschedule)}; });
  document.querySelectorAll("[data-status]").forEach(function (s) {
    s.onchange = async function () {
      try {
        await api("/api/appointments/" + s.dataset.status + "/status", {
          method: "PATCH",
          body: JSON.stringify({ status: s.value }),
        });
        await load(false);
        notify("Queue status updated.");
      } catch (e) {
        notify(e.message);
      }
    };
  });
}
function modal(title, sub, fields, route, after, appointmentId, httpMethod) {
  var back = document.createElement("div");
  back.className = "modal-backdrop";
  var appointmentFlow=route==="/api/appointments";
  back.innerHTML =
    '<form class="modal-card"><button type="button" class="modal-close">×</button><p class="eyebrow">CLINIC WORKSPACE</p><h2>' +
    title +
    '</h2><p class="muted">' +
    sub +
    '</p><div class="form-grid">' +
    fields +
    '</div><div class="modal-actions">' +
    (appointmentFlow ? '' : '<button type="button" class="button secondary cancel">Cancel</button>') +
    '<button class="button primary appointment-save" type="submit" ' + (appointmentFlow ? 'hidden' : '') + '>Save</button></div><p class="form-error"></p></form>';
  document.body.append(back);
  var closeOnly=appointmentFlow;
  back.querySelectorAll(closeOnly?".modal-close":".modal-close,.cancel").forEach(function (b) {
    b.onclick = function () {
      back.remove();
    };
  });
  if(closeOnly){back.querySelector(".cancel")?.remove();back.querySelector(".modal-card")?.classList.add("registration-card","appointment-request-card");}
  else back.onclick = function (e) { if (e.target === back) back.remove(); };
  back.querySelector("form").onsubmit = async function (e) {
    e.preventDefault();
    if(e.currentTarget.dataset.appointmentFlow==="1"&&e.currentTarget.dataset.appointmentTab!=="details")return;
    try {
      await api(route, {
        method: httpMethod || "POST",
        body: JSON.stringify(
          Object.assign(
            Object.fromEntries(new FormData(e.currentTarget)),
            appointmentId ? { appointmentId: Number(appointmentId) } : {},
          ),
        ),
      });
      back.remove();
      state.page = after;
      await load(false);
      notify("Saved successfully.");
    } catch (err) {
      back.querySelector(".form-error").textContent = err.message;
    }
  };
}
function patientModal() {
  modal(
    "Add a patient",
    "Create a basic clinic record.",
    '<label class="wide">Full name<input name="fullName" required></label><label>Age<input name="age" type="number" min="0" max="120" value="18"></label><label>Phone<input name="phone"></label><label class="wide">Email<input name="email" type="email"></label><label class="wide">Visit note<input name="concern"></label>',
    "/api/patients",
    "patients",
  );
}
function inventoryModal() {
  modal(
    "Add inventory item",
    "Add a clinic supply and its starting stock level.",
    '<label class="wide">Item name<input name="itemName" maxlength="120" required></label><label>Category<input name="category" maxlength="80" required></label><label>Unit<input name="unit" maxlength="30" value="pcs" required></label><label>Starting stock<input name="stock" type="number" min="0" step="1" value="0" required></label><label>Reorder level<input name="reorderLevel" type="number" min="0" step="1" value="5" required></label>',
    "/api/inventory",
    "inventory",
  );
}
function appointmentModal() {
  var patient = state.user.role === "patient";
  var reasons = [
    "Eye checking",
    "Eye check-up",
    "General eye check-up",
    "Vision consultation",
    "Follow-up visit",
    "Eye drops / medication",
    "Eyeglasses / lenses",
    "Other",
  ];
  var reasonOptions = reasons
    .map(function (r) {
      return "<option>" + r + "</option>";
    })
    .join("");
  var times = [
    "08:30",
    "09:00",
    "09:30",
    "10:00",
    "10:30",
    "11:00",
    "13:00",
    "13:30",
    "14:00",
    "14:30",
    "15:00",
    "15:30",
  ];
  var timeOptions = times
    .map(function (t) {
      return "<option>" + t + "</option>";
    })
    .join("");
  var patientField = patient
    ? ""
    : '<label class="wide">Patient<select name="patientId" required>' +
      state.data.patients
        .map(function (p) {
          return (
            '<option value="' +
            p.id +
            '">' +
            esc(p.full_name) +
            " · " +
            esc(p.patient_no) +
            "</option>"
          );
        })
        .join("") +
      "</select></label>";
  var title = patient ? "Request an appointment" : "Schedule a visit";
  var description = patient
    ? "Choose a date and time. Clinic staff will update your appointment status."
    : "Add a patient to the clinic schedule.";
  var timeOptions12 = ["08:30","09:00","09:30","10:00","10:30","11:00","13:00","13:30","14:00","14:30","15:00","15:30"].map(function(t){var h=Number(t.slice(0,2)),label=(h>12?h-12:h)+t.slice(2)+(h<12?" AM":" PM");return '<option value="'+t+'">'+label+'</option>';}).join("");
  var fields =
    patientField +
    aiIntakeFields() +
    '<label>Appointment date<input name="appointmentDate" type="hidden" min="' +
    dateInput(0) +
    '" value="' +
    dateInput(1) +
    '" required></label><label>Available time<select name="appointmentTime" required>' +
    timeOptions12 +
    '</select></label><label class="wide">Visit reason<select name="reason" required>' +
    reasonOptions +
    "</select></label>";
  modal(title, description, fields, "/api/appointments", "queue");
  var form=document.querySelector(".modal-backdrop form"),date=form&&form.querySelector('[name="appointmentDate"]'),time=form&&form.querySelector('[name="appointmentTime"]');
  if(date&&time){
    form.dataset.appointmentFlow="1";var dateLabel=date.closest("label"),timeLabel=time.closest("label"),grid=form.querySelector(".form-grid"),patientLabel=grid.querySelector('[name="patientId"]')?.closest("label"),reasonLabel=grid.querySelector('[name="reason"]').closest("label"),concernLabel=grid.querySelector('[name="concern"]')?.closest("label"),aiTools=grid.querySelector(".ai-intake-tools");
    var tabs=document.createElement("div");tabs.className="registration-tabs";tabs.setAttribute("role","tablist");tabs.innerHTML='<button type="button" role="tab" aria-selected="true" data-tab="schedule">1 · Appointment schedule</button><button type="button" role="tab" aria-selected="false" data-tab="details" disabled>2 · Visit details</button>';
    var schedulePane=document.createElement("section"),detailsPane=document.createElement("section");schedulePane.className="registration-pane";detailsPane.className="registration-pane";detailsPane.hidden=true;schedulePane.append(dateLabel,timeLabel);var detailFields=[patientLabel,reasonLabel,concernLabel,aiTools].filter(Boolean);detailsPane.append.apply(detailsPane,detailFields);grid.replaceChildren(tabs,schedulePane,detailsPane);
    var actions=form.querySelector(".modal-actions"),save=actions.querySelector('button[type="submit"]'),next=document.createElement("button"),backButton=document.createElement("button");next.type="button";next.className="button primary";next.textContent="Check availability & continue";next.disabled=true;backButton.type="button";backButton.className="button secondary";backButton.textContent="Back";backButton.hidden=true;actions.insertBefore(backButton,save);actions.insertBefore(next,save);save.hidden=true;
    var activeTab="schedule",ready=false,detailTab=tabs.querySelector('[data-tab="details"]');form.dataset.appointmentTab="schedule";
    function show(tab){activeTab=tab;form.dataset.appointmentTab=tab;schedulePane.hidden=tab!=="schedule";detailsPane.hidden=tab!=="details";tabs.querySelectorAll("[data-tab]").forEach(function(b){b.setAttribute("aria-selected",String(b.dataset.tab===tab));});next.hidden=tab!=="schedule";backButton.hidden=tab!=="details";save.hidden=tab!=="details";}
    function enableNext(){var selected=time.selectedOptions[0];next.disabled=!(ready&&selected&&!selected.disabled);detailTab.disabled=next.disabled;}
    tabs.querySelectorAll("[data-tab]").forEach(function(b){b.onclick=function(){if(b.dataset.tab==="schedule"||!b.disabled)show(b.dataset.tab);};});next.onclick=function(){if(!next.disabled)show("details");else notify("Pumili muna ng available na date at oras.");};backButton.onclick=function(){show("schedule");};
    attachAvailabilityCalendar(date,dateLabel);
    var notice;
    async function refreshSlots(){if(!date.value)return;ready=false;enableNext();time.disabled=true;try{var info=await api("/api/appointments/availability");setTimeOptions(time,info);var booked=await api("/api/appointments/by-date?date="+encodeURIComponent(date.value)),taken=booked.map(function(v){return String(v.appointment_time).slice(0,5)}),weekday=new Date(date.value+"T00:00:00").getDay(),open=info.workingDays.includes(weekday);Array.from(time.options).forEach(function(o){var minutes=Number(o.value.slice(0,2))*60+Number(o.value.slice(3,5)),start=Number(info.startTime.slice(0,2))*60+Number(info.startTime.slice(3,5)),end=Number(info.endTime.slice(0,2))*60+Number(info.endTime.slice(3,5)),closed=!open||minutes<start||minutes>=end||(minutes-start)%info.slotMinutes!==0;o.disabled=closed||taken.includes(o.value);o.textContent=o.textContent.replace(/ · (Taken|Closed|Available)$/,'')+(taken.includes(o.value)?' · Taken':closed?' · Closed':' · Available')});if(time.selectedOptions[0]?.disabled)time.value=Array.from(time.options).find(function(o){return !o.disabled})?.value||'';time.disabled=false;ready=true;if(!notice){notice=document.createElement("small");notice.className="availability-message";timeLabel.appendChild(notice);}var selected=time.selectedOptions[0],available=!!selected&&!selected.disabled,hasOpenSlot=Array.from(time.options).some(function(o){return !o.disabled});notice.textContent=available?"🟢 Available: "+shortDate(date.value)+" · "+timeLabelText(selected):hasOpenSlot?"Pumili ng available na oras.":"🔴 Walang available na oras sa petsang ito.";notice.classList.toggle("availability-error",!available&&!hasOpenSlot);ready=available;enableNext();if(available)notify("Available ang napiling appointment: "+shortDate(date.value)+" · "+timeLabelText(selected));else if(!hasOpenSlot)notify("Hindi available ang petsang ito. Pumili ng ibang araw.");}catch(e){time.disabled=false;notify(e.message);}}
    function timeLabelText(option){return option?option.textContent.replace(/ · Available$/,''):"";}
    date.addEventListener("change",refreshSlots);time.addEventListener("change",refreshSlots);date.dispatchEvent(new Event("change"));
  }
}
function consultationModal(id) {
  var visit = state.data.queue.find(function (v) {
    return String(v.id) === String(id);
  });
  if (!visit) return;
  var old =
    state.consultations.find(function (n) {
      return String(n.appointment_id) === String(id);
    }) || {};
  modal(
    "Record consultation",
    "Enter the doctor’s findings for " + esc(visit.full_name) + ".",
    '<label class="wide">Diagnosis<input name="diagnosis" value="' +
      esc(old.diagnosis || "") +
      '" required></label><label class="wide">Exam results<textarea name="examNotes" rows="3">' +
      esc(old.exam_notes || "") +
      '</textarea></label><label class="wide">Prescription<textarea name="prescription" rows="2">' +
      esc(old.prescription || "") +
      '</textarea></label><label>Follow-up date<input name="followupDate" type="date" value="' +
      esc(old.followup_date || "") +
      '"></label><label>Follow-up time<input name="followupTime" type="time" value="' + esc(old.followup_time ? String(old.followup_time).slice(0,5) : "") + '"></label>',
    "/api/consultations",
    "queue",
    id,
  );
}
function paymentModal() {
  var options = state.data.patients
    .map(function (p) {
      return (
        '<option value="' +
        p.id +
        '">' +
        esc(p.full_name) +
        " · " +
        esc(p.patient_no) +
        "</option>"
      );
    })
    .join("");
  modal(
    "Log a payment",
    "Add a payment record for a clinic visit.",
    '<label class="wide">Patient<select name="patientId" required>' +
      options +
      '</select></label><label>Amount (₱)<input name="amount" type="number" min="1" step="0.01" required></label><label>Method<select name="method"><option>Cash</option><option>Card</option><option>Online transfer</option></select></label>',
    "/api/payments",
    "payments",
  );
}
async function logout() {
  var back = document.createElement("div");
  back.className = "modal-backdrop";
  back.innerHTML =
    '<section class="modal-card confirm-card" role="dialog" aria-modal="true" aria-labelledby="logout-title"><div class="confirm-mark">↗</div><p class="eyebrow">DOCTOR E VISION CARE CLINIC</p><h2 id="logout-title">Log out of EyeTrack?</h2><p class="muted">You can sign in again any time to check your appointments and clinic records.</p><div class="modal-actions"><button type="button" class="button secondary stay-button">Stay signed in</button><button type="button" class="button primary logout-confirm">Log out</button></div></section>';
  document.body.append(back);
  back.querySelector(".stay-button").onclick = function () {
    back.remove();
  };
  back.onclick = function (e) {
    if (e.target === back) back.remove();
  };
  back.querySelector(".logout-confirm").onclick = async function () {
    try {
      await api("/api/logout", { method: "POST" });
    } catch (e) {}
    localStorage.removeItem("eyetrack_token");
    state.token = null;
    state.user = null;
    state.data = null;
    state.consultations = [];
    back.remove();
    login();
    notify("You have been logged out.");
  };
  back.querySelector(".stay-button").focus();
}
async function load(show) {
  if (show)
    app.innerHTML =
      '<div class="loading"><span class="spinner"></span> Opening your clinic workspace…</div>';
  try {
    if (!state.user) state.user = await api("/api/me");
    state.data = await api("/api/dashboard");
    if(state.user.role==="staff"||state.user.role==="doctor"){state.patientChartMonth=state.patientChartMonth||dateInput(0).slice(0,7);state.patientChartData=await api("/api/analytics/patients?month="+encodeURIComponent(state.patientChartMonth));}
    if(state.user.role==="staff"&&state.page==="payments")await fetchPaymentMonth(state.paymentMonth||dateInput(0).slice(0,7));
    state.availability = state.user.role === "staff" || state.user.role === "doctor" || state.user.role === "patient" ? await api("/api/appointments/availability") : null;
    var stockWarnings=(state.data.inventory||[]).filter(function(i){return +i.stock<=+i.reorder_level;}),warningSignature=stockWarnings.map(function(i){return i.id+":"+i.stock;}).sort().join("|");
    if(state.user.role!=="patient"&&warningSignature!==state.stockWarningSignature){if(stockWarnings.length){var out=stockWarnings.filter(function(i){return +i.stock===0;}),low=stockWarnings.filter(function(i){return +i.stock>0;});notify((out.length?"OUT OF STOCK: "+out.map(function(i){return i.item_name;}).join(", "):"")+(out.length&&low.length?" · ":"")+(low.length?"LOW STOCK: "+low.map(function(i){return i.item_name;}).join(", "):""));}state.stockWarningSignature=warningSignature;}
    state.consultations =
      state.user.role === "doctor" || state.user.role === "patient"
        ? await api("/api/consultations")
        : [];
    state.accounts =
      state.user.role === "staff" ? await api("/api/accounts") : [];
    if (state.user.role !== "staff" && state.page === "accounts")
      state.page = "overview";
    if (state.user.role === "patient" && state.page !== "queue")
      state.page = "queue";
    render();
  } catch (e) {
    localStorage.removeItem("eyetrack_token");
    state.token = null;
    state.user = null;
    login();
  }
}
if ("serviceWorker" in navigator)
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  });
if (state.token) load(true);
else login();
