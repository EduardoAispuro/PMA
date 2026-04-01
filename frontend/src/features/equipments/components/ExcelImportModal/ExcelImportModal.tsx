import React, { useState } from 'react';

interface ExcelImportPreview {
  headers: string[];
  sample_data: Record<string, any>[];
  total_rows: number;
  mapping_suggestions: Record<string, string>;
}

interface ExcelImportResult {
  success: boolean;
  total_rows: number;
  imported_count: number;
  failed_count: number;
  errors: Array<{ row: number; field?: string; error: string }>;
  warnings: Array<{ row: number; field?: string; warning: string }>;
}

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  onImportComplete
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ExcelImportPreview | null>(null);
  const [result, setResult] = useState<ExcelImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'upload' | 'preview' | 'result'>('upload');

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setPreview(null);
      setResult(null);
      setStep('upload');
    }
  };

  const handlePreview = async () => {
    if (!file) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/equipos/import/preview', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Error al procesar el archivo');
      }

      const previewData = await response.json();
      setPreview(previewData);
      setStep('preview');
    } catch (error) {
      console.error('Error:', error);
      alert('Error al procesar el archivo. Verifique que sea un archivo Excel válido.');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/equipos/import', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Error durante la importación');
      }

      const importResult = await response.json();
      setResult(importResult);
      setStep('result');
      
      if (importResult.success || importResult.imported_count > 0) {
        onImportComplete();
      }
    } catch (error) {
      console.error('Error:', error);
      alert('Error durante la importación');
    } finally {
      setLoading(false);
    }
  };

  const resetModal = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setStep('upload');
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold text-gray-900">
              Importar Equipos desde Excel
            </h2>
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600 text-2xl"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6">
          {/* Step 1: Upload */}
          {step === 'upload' && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="text-5xl mb-4">📊</div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Seleccionar archivo Excel
                </h3>
                <p className="text-gray-600 mb-4">
                  Sube un archivo .xlsx o .xls con los datos de los equipos
                </p>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8">
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="excel-file"
                />
                <label
                  htmlFor="excel-file"
                  className="cursor-pointer flex flex-col items-center"
                >
                  <div className="text-3xl text-gray-400 mb-2">📤</div>
                  <span className="text-sm text-gray-600">
                    Haz clic para seleccionar un archivo
                  </span>
                </label>
              </div>

              {file && (
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Archivo seleccionado:</strong> {file.name}
                  </p>
                  <p className="text-sm text-blue-600">
                    Tamaño: {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              )}

              <div className="bg-yellow-50 p-4 rounded-lg">
                <h4 className="font-medium text-yellow-800 mb-2">
                  Formato esperado del Excel:
                </h4>
                <ul className="text-sm text-yellow-700 space-y-1">
                  <li>• <strong>numero_serie</strong> (requerido): Número de serie único</li>
                  <li>• <strong>tipo</strong>: desktop, laptop, servidor, otro</li>
                  <li>• <strong>marca</strong>: Marca del equipo</li>
                  <li>• <strong>modelo</strong>: Modelo del equipo</li>
                  <li>• <strong>fecha_compra</strong>: Fecha de compra (DD/MM/YYYY)</li>
                  <li>• <strong>estado</strong>: activo, en_mantenimiento, obsoleto, retirado</li>
                  <li>• <strong>factor_uso_nivel</strong> (opcional): low, medium, high. Si no se indica, se hereda del puesto.</li>
                  <li>• <strong>factor_uso</strong> (opcional, legado): valores numéricos 0.5/1.0/1.5 serán convertidos a bajo/medio/alto respectivamente.</li>
                  <li>• <strong>procesador</strong>: Especificación del procesador</li>
                  <li>• <strong>memoria_ram_gb</strong>: Memoria RAM en GB</li>
                  <li>• <strong>usuario</strong>: Nombre del usuario asignado</li>
                  <li>• <strong>departamento</strong>: Nombre del departamento</li>
                </ul>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={handleClose}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handlePreview}
                  disabled={!file || loading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? 'Procesando...' : 'Vista Previa'}
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Preview */}
          {step === 'preview' && preview && (
            <div className="space-y-6">
              <div className="text-center">
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Vista Previa de Datos
                </h3>
                <p className="text-gray-600">
                  Se encontraron {preview.total_rows} filas de datos
                </p>
              </div>

              <div className="bg-green-50 p-4 rounded-lg">
                <h4 className="font-medium text-green-800 mb-2">
                  Mapeo de Columnas Detectado:
                </h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {Object.entries(preview.mapping_suggestions).map(([excelCol, modelField]) => (
                    <div key={excelCol} className="text-green-700">
                      <strong>{excelCol}</strong> → {modelField}
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <h4 className="font-medium text-gray-900 mb-2">
                  Muestra de Datos (primeras 5 filas):
                </h4>
                <table className="min-w-full border border-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      {preview.headers.map((header) => (
                        <th key={header} className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase border-b">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.sample_data.map((row, index) => (
                      <tr key={index} className="border-b">
                        {preview.headers.map((header) => (
                          <td key={header} className="px-3 py-2 text-sm text-gray-900">
                            {row[header] || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setStep('upload')}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Volver
                </button>
                <button
                  onClick={handleImport}
                  disabled={loading}
                  className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
                >
                  {loading ? 'Importando...' : 'Confirmar Importación'}
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Result */}
          {step === 'result' && result && (
            <div className="space-y-6">
              <div className="text-center">
                {result.success ? (
                  <div className="text-5xl text-green-500 mb-4">✅</div>
                ) : (
                  <div className="text-5xl text-yellow-500 mb-4">⚠️</div>
                )}
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Resultado de la Importación
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="bg-blue-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-blue-600">{result.total_rows}</div>
                  <div className="text-sm text-blue-800">Total de filas</div>
                </div>
                <div className="bg-green-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-green-600">{result.imported_count}</div>
                  <div className="text-sm text-green-800">Importados</div>
                </div>
                <div className="bg-red-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-red-600">{result.failed_count}</div>
                  <div className="text-sm text-red-800">Fallidos</div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="bg-red-50 p-4 rounded-lg">
                  <h4 className="font-medium text-red-800 mb-2">Errores:</h4>
                  <div className="max-h-32 overflow-y-auto">
                    {result.errors.map((error, index) => (
                      <div key={index} className="text-sm text-red-700 mb-1">
                        Fila {error.row}: {error.error}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.warnings.length > 0 && (
                <div className="bg-yellow-50 p-4 rounded-lg">
                  <h4 className="font-medium text-yellow-800 mb-2">Advertencias:</h4>
                  <div className="max-h-32 overflow-y-auto">
                    {result.warnings.map((warning, index) => (
                      <div key={index} className="text-sm text-yellow-700 mb-1">
                        Fila {warning.row}: {warning.warning}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-3">
                <button
                  onClick={resetModal}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Importar Otro Archivo
                </button>
                <button
                  onClick={handleClose}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ExcelImportModal;
