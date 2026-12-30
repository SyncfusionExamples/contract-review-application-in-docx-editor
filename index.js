// Inject the Toolbar module required by DocumentEditorContainer.
ej.documenteditor.DocumentEditorContainer.Inject(ej.documenteditor.Toolbar);

var serviceUrl = 'http://localhost:62870/api/documenteditor/'; // Demo only; host your own service in production.
var SUPPORTED_EXTENSIONS = ['.docx', '.sfdt'];
var DEFAULT_FILE_HINT = 'Supported formats: SFDT, DOCX';

var editor1, editor2;
var originalFile = null, revisedFile = null;

// Syncfusion buttons wrap the existing markup elements.
var compareButtonEJ = new ej.buttons.Button({ isPrimary: true, disabled: true }, '#compareButton');
var downloadButtonEJ = new ej.buttons.Button({ iconCss: 'e-icons e-download', cssClass: 'e-outline e-primary', disabled: true }, '#downloadButton');
var pdfButtonEJ = new ej.buttons.Button({ iconCss: 'e-icons e-file-pdf', cssClass: 'e-outline e-primary', disabled: true }, '#pdfButton');
var showRevisionsButtonEJ = new ej.buttons.Button({ iconCss: 'e-icons e-eye' }, '#showRevisionsButton');

var showTrackedChanges = document.getElementById('showResultCheckbox');
var editor2Label = document.getElementById('rightEditorTitle');
var showRevisionsButton = document.getElementById('showRevisionsButton');

editor1 = new ej.documenteditor.DocumentEditorContainer({ serviceUrl: serviceUrl, enableToolbar: false, showPropertiesPane: false, height: '100%' });
editor1.appendTo('#editorContainer1');
editor2 = new ej.documenteditor.DocumentEditorContainer({ serviceUrl: serviceUrl, enableToolbar: false, showPropertiesPane: false, height: '100%' });
editor2.appendTo('#editorContainer2');

// Load the bundled sample documents and keep both editors scrolled together.
editor1.documentEditor.open(JSON.stringify(window.originalDocument));
editor2.documentEditor.showRevisions = false;
editor2.documentEditor.open(JSON.stringify(window.revisedDocument));
wireScrollSync();

// Wire the remaining controls.
document.getElementById('addCommentButton').addEventListener('mousedown', function (e) { e.preventDefault(); });
document.getElementById('addCommentButton').addEventListener('click', function () {
    editor2.documentEditor.editor.insertComment();
});
document.getElementById('compareButton').addEventListener('click', function () {
    onCompare(originalFile, revisedFile, showTrackedChanges.checked);
});
document.getElementById('downloadButton').addEventListener('click', onDownload);
document.getElementById('pdfButton').addEventListener('click', pdfExport);

showRevisionsButton.addEventListener('click', function () {
    editor2.documentEditor.showRevisions = !editor2.documentEditor.showRevisions;
    showRevisionsButtonEJ.content = editor2.documentEditor.showRevisions ? 'Hide Review Pane' : 'Show Review Pane';
});

showTrackedChanges.addEventListener('change', function (e) {
    editor2Label.textContent = e.target.checked ? 'Result Document (with tracked changes)' : 'Revised Document';
    showRevisionsButton.style.display = e.target.checked ? 'block' : 'none';
});

document.getElementById('originalFileInput').addEventListener('change', function (e) {
    originalFile = e.target.files[0] || null;
    refreshState();
});
document.getElementById('revisedFileInput').addEventListener('change', function (e) {
    revisedFile = e.target.files[0] || null;
    refreshState();
});

wireRemoveControl('removeOriginalFile', function () { originalFile = null; });
wireRemoveControl('removeRevisedFile', function () { revisedFile = null; });

refreshState();

function refreshState() {
    var ready = originalFile !== null && revisedFile !== null;
    compareButtonEJ.disabled = downloadButtonEJ.disabled = pdfButtonEJ.disabled = !ready;
    setFileNameLabel('originalFileName', originalFile);
    setFileNameLabel('revisedFileName', revisedFile);
}

function setFileNameLabel(elementId, file) {
    document.getElementById(elementId).textContent =
        file ? file.name + ' (' + Math.round(file.size / 1024) + ' KB)' : DEFAULT_FILE_HINT;
}

function wireRemoveControl(elementId, clearFile) {
    var element = document.getElementById(elementId);
    var remove = function (e) {
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        clearFile();
        refreshState();
    };
    element.addEventListener('click', remove);
    element.addEventListener('keydown', remove);
}

function toggleWaitingIndicator(show) {
    document.getElementById('popup-overlay').style.display = show ? 'block' : 'none';
    document.getElementById('waiting-popup').style.display = show ? 'block' : 'none';
}

function wireScrollSync() {
    var sync = function (source, target) {
        source.viewChange = function () {
            target.selection.setScrollPosition(source.selection.getScrollPosition());
        };
    };
    sync(editor1.documentEditor, editor2.documentEditor);
    sync(editor2.documentEditor, editor1.documentEditor);
}

function extensionOf(file) {
    return file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
}

function isSupportedFormatType(extension) {
    return SUPPORTED_EXTENSIONS.indexOf(extension) !== -1;
}

function onCompare(original, revised, showResult) {
    if (!isSupportedFormatType(extensionOf(original)) || !isSupportedFormatType(extensionOf(revised))) {
        alert('The source and revised file should be either in SFDT or DOCX. Please try again.');
        compareButtonEJ.disabled = downloadButtonEJ.disabled = pdfButtonEJ.disabled = true;
        return;
    }
    downloadButtonEJ.disabled = true;
    showRevisionsButtonEJ.content = 'Show Review Pane';
    toggleWaitingIndicator(true);
    // Yield to the browser so the waiting indicator paints before the requests start.
    setTimeout(function () {
        loadDocuments(original, revised, showResult)
            .catch(function (error) { alert('Failed to complete comparison: ' + error.message); })
            .then(function () { toggleWaitingIndicator(false); });
    }, 0);
}

function loadDocuments(original, revised, showResult) {
    var work = showResult
        ? openFileInEditor(original, editor1)
            .then(function () { return loadComparedDocumentAndOpen(original, revised); })
        : openFileInEditor(original, editor1)
            .then(function () { return openFileInEditor(revised, editor2); });
    return work.then(function () { downloadButtonEJ.disabled = false; });
}

function onDownload() {
    editor2.documentEditor.save('Result', 'Docx');
}

function pdfExport() {
    fetch(serviceUrl + 'ExportPdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        body: JSON.stringify({ Content: editor2.documentEditor.serialize() })
    })
        .then(function (response) {
            if (!response.ok) throw new Error('PDF export request failed.');
            return response.blob();
        })
        .then(function (blob) {
            if (blob.type !== 'application/pdf' || !blob.size) throw new Error('Invalid PDF response.');
            downloadBlob(blob, 'Result.pdf');
        })
        .catch(function () { alert('Failed to export PDF.'); });
}

function downloadBlob(blob, fileName) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function openFileInEditor(file, editor) {
    var extension = extensionOf(file);
    if (extension === '.sfdt') {
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function (e) { openSfdt(editor, e.target.result, resolve, reject); };
            reader.onerror = reject;
            reader.readAsText(file);
        });
    }
    if (isSupportedFormatType(extension)) {
        var formData = new FormData();
        formData.append('file', file);
        return fetch(serviceUrl + 'Import', { method: 'POST', body: formData })
            .then(function (response) {
                if (!response.ok) throw new Error('Failed import');
                return response.text();
            })
            .then(function (sfdt) {
                return new Promise(function (resolve, reject) { openSfdt(editor, sfdt, resolve, reject); });
            });
    }
    alert('Unsupported file type.');
    compareButtonEJ.disabled = downloadButtonEJ.disabled = pdfButtonEJ.disabled = true;
    return Promise.reject(new Error('Unsupported file type'));
}

function openSfdt(editor, sfdt, resolve, reject) {
    if (!editor || !editor.documentEditor) {
        reject(new Error('Editor not ready'));
        return;
    }
    editor.documentEditor.showRevisions = false;
    editor.documentEditor.open(sfdt);
    resolve();
}

function loadComparedDocumentAndOpen(original, revised) {
    var formData = new FormData();
    formData.append('originalFile', original);
    formData.append('revisedFile', revised);
    formData.append('author', 'Author');
    formData.append('dateTime', new Date().toISOString());
    return fetch(serviceUrl + 'CompareDocuments', { method: 'POST', body: formData })
        .then(function (response) {
            if (!response.ok) throw new Error('Compare failed');
            return response.text();
        })
        .then(function (sfdt) {
            return new Promise(function (resolve, reject) { openSfdt(editor2, sfdt, resolve, reject); });
        });
}