import { useEffect, useMemo, useState } from "react";
import "./App.css";

const API_URL = "http://localhost:5000";

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "");
}

function App() {
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("All");
  const [selectedFile, setSelectedFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [uploadSummary, setUploadSummary] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Fetch leads from Node.js backend
  useEffect(() => {
    const controller = new AbortController();

    async function fetchLeads() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_URL}/leads?search=${encodeURIComponent(search)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error("Unable to fetch leads from server.");
        }

        const data = await response.json();

        setLeads(Array.isArray(data) ? data : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Could not connect to backend.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchLeads();

    return () => controller.abort();
  }, [search, refreshKey]);

  // Company filter options
  const companies = useMemo(() => {
    return [...new Set(leads.map((lead) => lead.company).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b),
    );
  }, [leads]);

  // Apply company filter
  const filteredLeads = useMemo(() => {
    if (companyFilter === "All") return leads;

    return leads.filter((lead) => lead.company === companyFilter);
  }, [leads, companyFilter]);

  const invalidEmailCount = leads.filter(
    (lead) => !isValidEmail(lead.email),
  ).length;

  // CSV file selection
  function handleFileChange(event) {
    const file = event.target.files?.[0];

    setError("");
    setSuccess("");
    setUploadSummary(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Please select a CSV file.");
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
  }

  // Upload CSV to Node.js
  async function handleUpload() {
    if (!selectedFile) {
      setError("Please choose a CSV file first.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccess("");
      setUploadSummary(null);

      const csvContent = await selectedFile.text();

      const response = await fetch(`${API_URL}/upload`, {
        method: "POST",
        headers: {
          "Content-Type": "text/csv",
        },
        body: csvContent,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || result.message || "Upload failed.");
      }

      setUploadSummary(result);
      setSuccess(result.message || "CSV imported successfully!");
      setSelectedFile(null);

      // Clear file input and refresh table
      const fileInput = document.getElementById("csvFile");
      if (fileInput) fileInput.value = "";

      setRefreshKey((previous) => previous + 1);
    } catch (err) {
      setError(err.message || "Something went wrong during upload.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">L</div>
          <div>
            <h2>LeadFlow</h2>
            <span>Management Suite</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="sidebar-nav">
          <a href="#dashboard" className="nav-link active">
            <span>▦</span> Dashboard
          </a>

          <a href="#leads" className="nav-link">
            <span>♙</span> All Leads
          </a>

          <a href="#import" className="nav-link">
            <span>⇧</span> Import CSV
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">✦</div>
            <strong>LeadFlow Workspace</strong>
            <p>Keep your business contacts organized in one place.</p>
          </div>
          <div className="sidebar-footer">
            <span className="online-dot"></span>
            Your leads, organized.
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content" id="dashboard">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Workspace / Dashboard</div>
            <h1>Lead Management</h1>
          </div>

          <div className="topbar-right">
            <span className="status-pill">
              <span className="online-dot"></span>
              System online
            </span>
            <div className="profile-avatar">LM</div>
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <h2>Welcome to your workspace 👋</h2>
            <p>Import, organize and manage all your business leads.</p>
          </div>

          <div className="date-label">LEAD MANAGEMENT SYSTEM</div>
        </section>

        {/* Statistics */}
        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon blue">♙</div>
              <span className="stat-tag">DATABASE</span>
            </div>
            <h3>{leads.length}</h3>
            <p>Total Leads</p>
            <div className="stat-description">Records stored in MySQL</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon orange">⧉</div>
              <span className="stat-tag">LATEST IMPORT</span>
            </div>
            <h3>{uploadSummary?.duplicatesRemoved ?? 0}</h3>
            <p>Duplicates Removed</p>
            <div className="stat-description">Duplicate emails detected</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon red">!</div>
              <span className="stat-tag">VALIDATION</span>
            </div>
            <h3>{invalidEmailCount}</h3>
            <p>Invalid Emails</p>
            <div className="stat-description">
              Email formats needing attention
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <div className="stat-icon green">✓</div>
              <span className="stat-tag">DATABASE</span>
            </div>
            <h3>{leads.length - invalidEmailCount}</h3>
            <p>Valid Emails</p>
            <div className="stat-description">
              Email formats passing validation
            </div>
          </div>
        </section>

        {/* CSV upload */}
        <section className="panel upload-panel" id="import">
          <div className="panel-heading">
            <div>
              <h2>Import Leads</h2>
              <p>Upload your CSV file to add leads to your database.</p>
            </div>
            <div className="panel-icon">⇧</div>
          </div>

          <div className="upload-area">
            <div className="upload-symbol">⇧</div>
            <h3>Select your CSV file</h3>
            <p>
              Choose a CSV file containing name, email, company and country.
            </p>

            <label htmlFor="csvFile" className="choose-file-btn">
              Browse CSV File
            </label>

            <input
              id="csvFile"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              hidden
            />

            <div className="file-name">
              {selectedFile
                ? `Selected: ${selectedFile.name}`
                : "No file selected"}
            </div>
          </div>

          <div className="upload-actions">
            <span className="format-hint">
              Expected columns: name, email, company, country
            </span>

            <button
              className="primary-btn"
              onClick={handleUpload}
              disabled={uploading || !selectedFile}
            >
              {uploading ? "Importing..." : "Import Leads →"}
            </button>
          </div>

          {error && (
            <div className="message error-message">
              <strong>!</strong> {error}
            </div>
          )}

          {success && (
            <div className="message success-message">
              <strong>✓</strong> {success}
            </div>
          )}

          {uploadSummary && (
            <div className="import-result">
              <h3>Import Summary</h3>
              <div className="result-grid">
                <div>
                  <strong>{uploadSummary.totalRows}</strong>
                  <span>Total rows</span>
                </div>
                <div>
                  <strong>{uploadSummary.inserted}</strong>
                  <span>Inserted</span>
                </div>
                <div>
                  <strong>{uploadSummary.duplicatesRemoved}</strong>
                  <span>Duplicates</span>
                </div>
                <div>
                  <strong>{uploadSummary.invalidRows}</strong>
                  <span>Invalid rows</span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Lead table */}
        <section className="panel leads-panel" id="leads">
          <div className="panel-heading leads-heading">
            <div>
              <h2>Lead Directory</h2>
              <p>View and search your saved business contacts.</p>
            </div>
            <span className="record-count">{filteredLeads.length} Records</span>
          </div>

          <div className="table-toolbar">
            <div className="search-box">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Search by name or company..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <select
              value={companyFilter}
              onChange={(event) => setCompanyFilter(event.target.value)}
              className="company-select"
            >
              <option value="All">All Companies</option>
              {companies.map((company) => (
                <option key={company} value={company}>
                  {company}
                </option>
              ))}
            </select>
          </div>

          {error && leads.length === 0 && (
            <div className="table-error">Backend connection issue: {error}</div>
          )}

          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>LEAD NAME</th>
                  <th>EMAIL ADDRESS</th>
                  <th>COMPANY</th>
                  <th>COUNTRY</th>
                  <th>EMAIL STATUS</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="empty-state">
                      Loading leads...
                    </td>
                  </tr>
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="empty-state">
                      No leads found. Upload a CSV file to get started.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const valid = isValidEmail(lead.email);

                    return (
                      <tr key={lead.id}>
                        <td>
                          <div className="lead-name">
                            <div className="name-avatar">
                              {(lead.name || "?").charAt(0).toUpperCase()}
                            </div>
                            <strong>{lead.name}</strong>
                          </div>
                        </td>

                        <td>
                          <span
                            className={valid ? "email-text" : "email-invalid"}
                          >
                            {lead.email}
                          </span>
                        </td>

                        <td>{lead.company || "—"}</td>
                        <td>{lead.country || "—"}</td>

                        <td>
                          <span
                            className={`email-badge ${valid ? "valid" : "invalid"}`}
                          >
                            <span></span>
                            {valid ? "Valid" : "Invalid"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="table-footer">
            Showing {filteredLeads.length} of {leads.length} loaded leads
          </div>
        </section>

        <footer className="page-footer">
          <span>© 2026 LeadFlow. Lead Management System.</span>
          <span>React + Node.js + MySQL</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
