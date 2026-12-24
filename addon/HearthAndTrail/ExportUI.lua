local _, HT = ...

local exportFrame = nil

local function CreateExportFrame()
  local template = type(BackdropTemplateMixin) == "table" and "BackdropTemplate" or nil
  local frame = CreateFrame("Frame", "HearthAndTrailExportFrame", UIParent, template)
  frame:SetSize(640, 420)
  frame:SetPoint("CENTER")
  frame:SetFrameStrata("DIALOG")
  frame:EnableMouse(true)
  frame:SetMovable(true)
  frame:RegisterForDrag("LeftButton")
  frame:SetScript("OnDragStart", frame.StartMoving)
  frame:SetScript("OnDragStop", frame.StopMovingOrSizing)
  frame:Hide()

  if type(frame.SetBackdrop) == "function" then
    frame:SetBackdrop({
      bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
      edgeFile = "Interface\\DialogFrame\\UI-DialogBox-Gold-Border",
      tile = true,
      tileSize = 32,
      edgeSize = 24,
      insets = { left = 6, right = 6, top = 6, bottom = 6 },
    })
  end

  local title = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlightLarge")
  title:SetPoint("TOPLEFT", 20, -18)
  title:SetText("Hearth and Trail — Chronicle Export")
  frame.title = title

  local closeX = CreateFrame("Button", nil, frame, "UIPanelCloseButton")
  closeX:SetPoint("TOPRIGHT", -6, -6)

  local summary = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  summary:SetPoint("TOPLEFT", 20, -44)
  summary:SetPoint("TOPRIGHT", -20, -44)
  summary:SetJustifyH("LEFT")
  summary:SetTextColor(0.85, 0.78, 0.58)
  frame.summary = summary

  local hint = frame:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
  hint:SetPoint("TOPLEFT", 20, -64)
  hint:SetText("Press Ctrl+C to copy this Chronicle export string.")

  local scrollBg = CreateFrame("Frame", nil, frame, template)
  scrollBg:SetPoint("TOPLEFT", 18, -82)
  scrollBg:SetPoint("BOTTOMRIGHT", -18, 52)
  if type(scrollBg.SetBackdrop) == "function" then
    scrollBg:SetBackdrop({
      bgFile = "Interface\\Tooltips\\UI-Tooltip-Background",
      edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
      tile = true,
      tileSize = 16,
      edgeSize = 12,
      insets = { left = 3, right = 3, top = 3, bottom = 3 },
    })
    scrollBg:SetBackdropColor(0.05, 0.06, 0.09, 0.95)
    scrollBg:SetBackdropBorderColor(0.45, 0.37, 0.22, 0.9)
  end

  local scrollFrame = CreateFrame("ScrollFrame", "HearthAndTrailExportScrollFrame", scrollBg, "UIPanelScrollFrameTemplate")
  scrollFrame:SetPoint("TOPLEFT", 8, -8)
  scrollFrame:SetPoint("BOTTOMRIGHT", -28, 8)

  local editBox = CreateFrame("EditBox", "HearthAndTrailExportEditBox", scrollFrame)
  editBox:SetMultiLine(true)
  editBox:SetAutoFocus(false)
  editBox:SetFontObject(ChatFontNormal)
  editBox:SetWidth(555)
  editBox:SetScript("OnEscapePressed", function()
    frame:Hide()
  end)
  editBox:SetScript("OnTextChanged", function(self, userInput)
    if not userInput then
      return
    end
    -- Keep export box read-only by restoring generated text if accidentally edited.
    if frame.exportString and self:GetText() ~= frame.exportString then
      self:SetText(frame.exportString)
      self:HighlightText()
    end
  end)
  scrollFrame:SetScrollChild(editBox)
  frame.editBox = editBox

  local selectBtn = CreateFrame("Button", nil, frame, "UIPanelButtonTemplate")
  selectBtn:SetSize(110, 26)
  selectBtn:SetPoint("BOTTOMLEFT", 18, 16)
  selectBtn:SetText("Select All")
  selectBtn:SetScript("OnClick", function()
    editBox:SetFocus()
    editBox:HighlightText()
  end)

  local closeBtn = CreateFrame("Button", nil, frame, "UIPanelButtonTemplate")
  closeBtn:SetSize(96, 26)
  closeBtn:SetPoint("BOTTOMRIGHT", -18, 16)
  closeBtn:SetText("Close")
  closeBtn:SetScript("OnClick", function()
    frame:Hide()
  end)

  if type(UISpecialFrames) == "table" then
    local found = false
    for _, name in ipairs(UISpecialFrames) do
      if name == "HearthAndTrailExportFrame" then
        found = true
        break
      end
    end
    if not found then
      table.insert(UISpecialFrames, "HearthAndTrailExportFrame")
    end
  end

  return frame
end

--- Generates the compressed Chronicle export string and displays the copy-paste modal.
function HT.ShowExportFrame()
  local exportString, stats, err = HT.ExportCharacterString()
  if not exportString then
    HT.Print("|cffff5555Export failed:|r " .. tostring(err or "unknown error"))
    return
  end

  if not exportFrame then
    exportFrame = CreateExportFrame()
  end

  exportFrame.exportString = exportString
  local truncNote = stats.truncated and " (trimmed to 3,000 events)" or ""
  exportFrame.summary:SetText(
    string.format(
      "%s (Lv %d)  •  %d events, %d snapshots%s  •  %.1f KB raw → %.1f KB compressed",
      stats.characterName or "Character",
      stats.level or 1,
      stats.eventCount or 0,
      stats.snapshotCount or 0,
      truncNote,
      (stats.rawBytes or 0) / 1024,
      (stats.encodedBytes or 0) / 1024
    )
  )

  exportFrame.editBox:SetText(exportString)
  exportFrame:Show()
  exportFrame.editBox:SetFocus()
  exportFrame.editBox:HighlightText()
end
