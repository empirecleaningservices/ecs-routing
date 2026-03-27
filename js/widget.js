/* ========================================
   ECS Email Routing Settings Widget
   Tries multiple SDK initialization paths
   ======================================== */

var APP_NAME = "lennar-post-ops";
var FORM_NAME = "Email_Routing";
var REPORT_NAME = "All_Email_Routing";
var allRules = [];
var sdkReady = false;
var creatorAPI = null; // Will hold reference to whichever API works

var reportForms = [
  { value: "Home_COR", label: "Home COR" },
  { value: "Commercial_COR", label: "Commercial COR" },
  { value: "Paint_Sweep", label: "Paint Sweep COR" },
  { value: "Carpet_Sweep", label: "Carpet Sweep COR" },
  { value: "Windows", label: "Final Clean COR" },
  { value: "Celebration_Clean", label: "Celebration Clean COR" },
  { value: "Buyers_Clean", label: "Buyers Clean COR" },
  { value: "Training_Acknowledgment", label: "Training Acknowledgment" },
  { value: "pre_clean_sir", label: "Pre Clean SIR" },
  { value: "Damage_Report", label: "Damage Report" },
  { value: "Injury_Report", label: "Injury Report" }
];

function setStatus(msg) {
  var el = document.getElementById("sdkStatus");
  if (el) el.textContent = msg;
  console.log("[ECS]", msg);
}

document.addEventListener("DOMContentLoaded", function() {
  populateFormDropdown();

  // Full environment dump
  console.log("========== ECS SDK DEBUG ==========");
  console.log("Location:", window.location.href);
  console.log("Parent === self:", window.parent === window);
  console.log("Top === self:", window.top === window);
  console.log("typeof ZOHO:", typeof ZOHO);
  if (typeof ZOHO !== "undefined") {
    console.log("ZOHO keys:", Object.keys(ZOHO));
    console.log("ZOHO.CREATOR:", typeof ZOHO.CREATOR);
    console.log("ZOHO.embeddedApp:", typeof ZOHO.embeddedApp);
    if (ZOHO.CREATOR) console.log("ZOHO.CREATOR keys:", Object.keys(ZOHO.CREATOR));
    if (ZOHO.embeddedApp) console.log("ZOHO.embeddedApp keys:", Object.keys(ZOHO.embeddedApp));
  }
  console.log("===================================");

  // Try all approaches in sequence
  tryAllApproaches(0);
});

var approaches = [
  {
    name: "ZOHO.CREATOR.init()",
    test: function() { return typeof ZOHO !== "undefined" && ZOHO.CREATOR && typeof ZOHO.CREATOR.init === "function"; },
    init: function(cb) {
      ZOHO.CREATOR.init().then(function(data) {
        console.log("CREATOR.init success:", data);
        creatorAPI = ZOHO.CREATOR.API;
        cb(true);
      }).catch(function(err) {
        console.log("CREATOR.init rejected:", err);
        // Sometimes init rejects but API still works
        if (ZOHO.CREATOR.API) {
          creatorAPI = ZOHO.CREATOR.API;
          cb(true);
        } else {
          cb(false);
        }
      });
    }
  },
  {
    name: "ZOHO.embeddedApp.init() then check CREATOR",
    test: function() { return typeof ZOHO !== "undefined" && ZOHO.embeddedApp && typeof ZOHO.embeddedApp.init === "function"; },
    init: function(cb) {
      ZOHO.embeddedApp.on("PageLoad", function(data) {
        console.log("embeddedApp PageLoad:", data);
      });
      ZOHO.embeddedApp.init().then(function(data) {
        console.log("embeddedApp.init success:", data);
        console.log("After embeddedApp init - ZOHO keys:", Object.keys(ZOHO));
        console.log("After embeddedApp init - ZOHO.CREATOR:", typeof ZOHO.CREATOR);
        if (ZOHO.CREATOR && ZOHO.CREATOR.API) {
          creatorAPI = ZOHO.CREATOR.API;
          cb(true);
        } else {
          console.log("embeddedApp initialized but CREATOR.API not available");
          cb(false);
        }
      }).catch(function(err) {
        console.log("embeddedApp.init rejected:", err);
        cb(false);
      });
    }
  },
  {
    name: "Direct ZOHO.CREATOR.API (no init)",
    test: function() { return typeof ZOHO !== "undefined" && ZOHO.CREATOR && ZOHO.CREATOR.API; },
    init: function(cb) {
      creatorAPI = ZOHO.CREATOR.API;
      cb(true);
    }
  }
];

function tryAllApproaches(index) {
  if (index >= approaches.length) {
    setStatus("All SDK methods failed. See console (F12) for debug info.");
    showEmptyState();
    return;
  }

  var approach = approaches[index];
  setStatus("Trying: " + approach.name + "...");

  if (!approach.test()) {
    console.log("Approach '" + approach.name + "' — prerequisite not met, skipping.");
    tryAllApproaches(index + 1);
    return;
  }

  // Set a timeout in case init hangs
  var timedOut = false;
  var timeout = setTimeout(function() {
    timedOut = true;
    console.log("Approach '" + approach.name + "' timed out after 5s");
    tryAllApproaches(index + 1);
  }, 5000);

  approach.init(function(success) {
    if (timedOut) return;
    clearTimeout(timeout);
    if (success && creatorAPI) {
      sdkReady = true;
      setStatus("Connected via " + approach.name);
      loadRules();
    } else {
      tryAllApproaches(index + 1);
    }
  });
}

function populateFormDropdown() {
  var select = document.getElementById("reportForm");
  reportForms.forEach(function(f) {
    var opt = document.createElement("option");
    opt.value = f.value;
    opt.textContent = f.label;
    select.appendChild(opt);
  });
}

/* ---- LOAD RULES ---- */
function loadRules() {
  showLoading();
  creatorAPI.getAllRecords({
    appName: APP_NAME,
    reportName: REPORT_NAME,
    page: 1,
    pageSize: 200
  }).then(function(response) {
    console.log("Load response:", response);
    allRules = (response.code === 3000 && response.data) ? response.data : [];
    renderRules();
  }).catch(function(err) {
    console.error("Load error:", err);
    allRules = [];
    renderRules();
    showToast("Could not load rules. Check console.", "error");
  });
}

/* ---- RENDER ---- */
function renderRules() {
  var tbody = document.getElementById("rulesBody");
  var countEl = document.getElementById("rulesCount");
  var emptyEl = document.getElementById("emptyState");
  var tableEl = document.getElementById("rulesTable");
  document.getElementById("loadingState").style.display = "none";

  if (allRules.length === 0) {
    tableEl.style.display = "none";
    emptyEl.style.display = "block";
    countEl.textContent = "0 rules";
    return;
  }

  tableEl.style.display = "table";
  emptyEl.style.display = "none";
  countEl.textContent = allRules.length + " rule" + (allRules.length !== 1 ? "s" : "");

  tbody.innerHTML = "";
  allRules.forEach(function(rule) {
    var id = rule.ID;
    var formVal = rule.Report_Form || "";
    var clientId = rule.Client_ID || "";
    var name = rule.Recipient_Name || "";
    var email = rule.Recipient_Email || "";
    var active = (rule.Active === "true" || rule.Active === true || (Array.isArray(rule.Active) && rule.Active.indexOf("true") > -1));
    var formLabel = formVal;
    reportForms.forEach(function(f) { if (f.value === formVal) formLabel = f.label; });

    var tr = document.createElement("tr");
    tr.innerHTML =
      '<td><span class="form-badge">' + esc(formLabel) + '</span></td>' +
      '<td>' + esc(clientId) + '</td>' +
      '<td>' + esc(name) + '</td>' +
      '<td>' + esc(email) + '</td>' +
      '<td><span class="' + (active ? 'status-active' : 'status-inactive') + '">' + (active ? 'Active' : 'Inactive') + '</span></td>' +
      '<td><div class="action-btns">' +
        '<button class="btn-toggle" onclick="toggleRule(\'' + id + '\',' + !active + ')">' + (active ? 'Disable' : 'Enable') + '</button>' +
        '<button class="btn-delete" onclick="deleteRule(\'' + id + '\')">Delete</button>' +
      '</div></td>';
    tbody.appendChild(tr);
  });
}

/* ---- ADD ---- */
function addRule() {
  if (!sdkReady) { showToast("SDK not connected. See status above.", "error"); return; }
  var form = document.getElementById("reportForm").value;
  var clientId = document.getElementById("clientId").value.trim();
  var name = document.getElementById("recipientName").value.trim();
  var email = document.getElementById("recipientEmail").value.trim();
  if (!form || !clientId || !name || !email) { showToast("Please fill in all fields.", "error"); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast("Please enter a valid email.", "error"); return; }

  var btn = document.querySelector(".btn-add");
  btn.disabled = true; btn.textContent = "Adding...";

  creatorAPI.addRecord({
    appName: APP_NAME, formName: FORM_NAME,
    data: { data: { Report_Form: form, Client_ID: clientId, Recipient_Name: name, Recipient_Email: email, Active: true } }
  }).then(function(r) {
    if (r.code === 3000) { showToast("Rule added!", "success"); clearForm(); loadRules(); }
    else { showToast("Error: " + (r.message || "Unknown"), "error"); }
    resetBtn(btn);
  }).catch(function(e) { console.error("Add error:", e); showToast("Failed to add rule.", "error"); resetBtn(btn); });
}

/* ---- TOGGLE ---- */
function toggleRule(id, newState) {
  if (!sdkReady) return;
  creatorAPI.updateRecord({
    appName: APP_NAME, reportName: REPORT_NAME, id: id,
    data: { data: { Active: newState } }
  }).then(function(r) {
    if (r.code === 3000) { showToast(newState ? "Enabled." : "Disabled.", "success"); loadRules(); }
    else { showToast("Error updating.", "error"); }
  }).catch(function(e) { showToast("Update failed.", "error"); });
}

/* ---- DELETE ---- */
function deleteRule(id) {
  if (!sdkReady || !confirm("Delete this rule? Cannot be undone.")) return;
  creatorAPI.deleteRecord({
    appName: APP_NAME, reportName: REPORT_NAME, criteria: "ID == " + id
  }).then(function(r) {
    if (r.code === 3000) { showToast("Deleted.", "success"); loadRules(); }
    else { showToast("Error deleting.", "error"); }
  }).catch(function(e) { showToast("Delete failed.", "error"); });
}

/* ---- HELPERS ---- */
function clearForm() { document.getElementById("reportForm").selectedIndex = 0; document.getElementById("clientId").value = ""; document.getElementById("recipientName").value = ""; document.getElementById("recipientEmail").value = ""; }
function showLoading() { document.getElementById("loadingState").style.display = "block"; document.getElementById("rulesTable").style.display = "none"; document.getElementById("emptyState").style.display = "none"; }
function showEmptyState() { document.getElementById("loadingState").style.display = "none"; document.getElementById("rulesTable").style.display = "none"; document.getElementById("emptyState").style.display = "block"; document.getElementById("rulesCount").textContent = "0 rules"; }
function esc(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
function resetBtn(b) { b.disabled = false; b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add Routing Rule'; }
function showToast(m, t) { var el = document.getElementById("toast"); el.textContent = m; el.className = "toast " + (t||"") + " show"; setTimeout(function(){ el.className = "toast"; }, 3000); }
