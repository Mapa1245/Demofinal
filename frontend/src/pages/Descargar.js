import React, { useState, useEffect } from 'react';
import axios from 'axios';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { Download, FileText, Image as ImageIcon, Save, Loader, Sparkles } from 'lucide-react';
import SidebarPrimary from '../components/SidebarPrimary';
import Navbar from '../components/Navbar';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { trackReportGenerated } from '../utils/achievementTracker';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Descargar = () => {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [loading, setLoading] = useState(false);
  const [projectData, setProjectData] = useState(null);
  const [aiReport, setAiReport] = useState('');
  const [generatingReport, setGeneratingReport] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      const response = await axios.get(`${API}/projects`);
      const primaryProjects = response.data.filter(p => p.educationLevel === 'primario');
      setProjects(primaryProjects);
      if (primaryProjects.length > 0) {
        setSelectedProject(primaryProjects[0].id);
        loadProjectData(primaryProjects[0].id);
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const loadProjectData = async (projectId) => {
    try {
      const [projectRes, datasetsRes, statsRes] = await Promise.all([
        axios.get(`${API}/projects/${projectId}`),
        axios.get(`${API}/datasets/${projectId}`),
        axios.get(`${API}/statistics/${projectId}`)
      ]);

      setProjectData({
        project: projectRes.data,
        datasets: datasetsRes.data,
        statistics: statsRes.data
      });
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleProjectChange = (projectId) => {
    setSelectedProject(projectId);
    loadProjectData(projectId);
    setAiReport(''); // Reset AI report when changing project
  };

  const generateAIReport = async () => {
    if (!selectedProject) {
      toast.error('Seleccioná un proyecto primero');
      return;
    }

    setGeneratingReport(true);
    try {
      const response = await axios.post(
        `${API}/reports/generate?project_id=${selectedProject}&education_level=primario`
      );
      setAiReport(response.data.report);
      
      // Track for achievements
      trackReportGenerated();
      
      toast.success('¡Reporte de IA generado! 🧠');
    } catch (error) {
      console.error('Error:', error);
      toast.error('Error al generar el reporte de IA');
    } finally {
      setGeneratingReport(false);
    }
  };

  const downloadPDF = async () => {
    if (!projectData) {
      toast.error('Seleccioná un proyecto primero');
      return;
    }

    setLoading(true);
    toast.info('Generando PDF... ⏳');

    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      let yPosition = 20;

      // Header
      pdf.setFillColor(219, 39, 119); // Pink
      pdf.rect(0, 0, pageWidth, 30, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(24);
      pdf.setFont('helvetica', 'bold');
      pdf.text('EstadísticaMente', pageWidth / 2, 15, { align: 'center' });
      pdf.setFontSize(12);
      pdf.text('Mi Reporte de Estadística', pageWidth / 2, 23, { align: 'center' });

      // Reset color
      pdf.setTextColor(0, 0, 0);
      yPosition = 40;

      // Project name
      pdf.setFontSize(18);
      pdf.setFont('helvetica', 'bold');
      pdf.text(projectData.project.name, 20, yPosition);
      yPosition += 10;

      // Date
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.text(`Fecha: ${new Date().toLocaleDateString('es-AR')}`, 20, yPosition);
      yPosition += 15;

      // Description
      if (projectData.project.description) {
        pdf.setFontSize(12);
        pdf.setFont('helvetica', 'bold');
        pdf.text('Descripcion:', 20, yPosition);
        yPosition += 7;
        pdf.setFont('helvetica', 'normal');
        const descLines = pdf.splitTextToSize(projectData.project.description, pageWidth - 40);
        pdf.text(descLines, 20, yPosition);
        yPosition += descLines.length * 7 + 10;
      }

      // Statistics
      if (projectData.statistics && projectData.statistics.length > 0) {
        const stats = projectData.statistics[0];
        
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text('Resultados:', 20, yPosition);
        yPosition += 10;

        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'normal');
        
        const statsData = [
          { label: 'Media (Promedio)', value: stats.mean?.toFixed(2) || 'N/A' },
          { label: 'Mediana (Del medio)', value: stats.median || 'N/A' },
          { label: 'Moda (Mas comun)', value: stats.mode || 'N/A' },
          { label: 'Rango (Diferencia)', value: stats.range || 'N/A' }
        ];

        statsData.forEach(stat => {
          if (yPosition > pageHeight - 30) {
            pdf.addPage();
            yPosition = 20;
          }
          pdf.text(`* ${stat.label}: ${stat.value}`, 25, yPosition);
          yPosition += 8;
        });
        yPosition += 10;
      }

      // Data table
      if (projectData.datasets && projectData.datasets.length > 0) {
        const dataset = projectData.datasets[0];
        if (dataset.variables && dataset.variables.length > 0) {
          const variable = dataset.variables[0];
          
          if (yPosition > pageHeight - 60) {
            pdf.addPage();
            yPosition = 20;
          }

          pdf.setFontSize(14);
          pdf.setFont('helvetica', 'bold');
          pdf.text('Mis Datos:', 20, yPosition);
          yPosition += 10;

          // Frequency table
          const valueCounts = {};
          variable.values.forEach(val => {
            valueCounts[val] = (valueCounts[val] || 0) + 1;
          });

          pdf.setFontSize(10);
          pdf.setFont('helvetica', 'bold');
          pdf.text('Valor', 25, yPosition);
          pdf.text('Cantidad', 100, yPosition);
          yPosition += 7;

          pdf.setFont('helvetica', 'normal');
          Object.entries(valueCounts).forEach(([value, count]) => {
            if (yPosition > pageHeight - 20) {
              pdf.addPage();
              yPosition = 20;
            }
            pdf.text(String(value), 25, yPosition);
            pdf.text(String(count), 100, yPosition);
            yPosition += 7;
          });
          yPosition += 10;
        }
      }

      // AI Report Section
      if (aiReport) {
        if (yPosition > pageHeight - 60) {
          pdf.addPage();
          yPosition = 20;
        }

        // AI Report Header
        pdf.setFillColor(139, 92, 246); // Purple
        pdf.rect(15, yPosition - 5, pageWidth - 30, 15, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.text('Reporte de Profe Marce (IA)', 20, yPosition + 5);
        yPosition += 20;

        pdf.setTextColor(0, 0, 0);
        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');

        // Clean markdown and split into lines
        const cleanReport = aiReport
          .replace(/#{1,6}\s/g, '') // Remove headers
          .replace(/\*\*/g, '')     // Remove bold
          .replace(/\*/g, '')       // Remove italic
          .replace(/`/g, '')        // Remove code
          .replace(/\n\n+/g, '\n')  // Multiple newlines to single
          .trim();

        const reportLines = pdf.splitTextToSize(cleanReport, pageWidth - 40);
        
        reportLines.forEach(line => {
          if (yPosition > pageHeight - 15) {
            pdf.addPage();
            yPosition = 20;
          }
          pdf.text(line, 20, yPosition);
          yPosition += 6;
        });
      }

      // Footer
      const totalPages = pdf.internal.pages.length - 1;
      for (let i = 1; i <= totalPages; i++) {
        pdf.setPage(i);
        pdf.setFontSize(8);
        pdf.setTextColor(128, 128, 128);
        pdf.text(`Pagina ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
        pdf.text('EstadísticaMente - CRM Educativo', pageWidth / 2, pageHeight - 5, { align: 'center' });
      }

      pdf.save(`${projectData.project.name.replace(/\s+/g, '_')}_Reporte.pdf`);
      toast.success('¡PDF descargado! 🎉');
    } catch (error) {
      console.error('Error:', error);
      toast.error('Error al generar PDF');
    } finally {
      setLoading(false);
    }
  };

  const exportProject = () => {
    if (!projectData) {
      toast.error('Seleccioná un proyecto primero');
      return;
    }

    const dataStr = JSON.stringify(projectData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${projectData.project.name.replace(/\s+/g, '_')}_Proyecto.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('¡Proyecto exportado! 💾');
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-teal-50 via-blue-50 to-purple-50">
      <SidebarPrimary />
      
      <div className="flex-1 ml-64">
        <Navbar projectName="Descargar" educationLevel="primario" />
        
        <div className="p-8">
          <div className="bg-gradient-to-r from-teal-500 via-blue-500 to-purple-500 rounded-3xl p-8 mb-8 text-white shadow-2xl">
            <h1 className="text-5xl font-heading font-black mb-2 flex items-center gap-3">
              <Download className="w-12 h-12" />
              ¡Descargar!
            </h1>
            <p className="text-2xl font-accent">Guardá tus trabajos y compartílos</p>
          </div>

          {/* Project Selector */}
          {projects.length > 0 && (
            <div className="bg-white rounded-3xl p-6 mb-8 border-4 border-blue-200">
              <label className="text-xl font-bold mb-3 block">Elegí tu Misión:</label>
              <Select value={selectedProject} onValueChange={handleProjectChange}>
                <SelectTrigger className="text-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projects.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Download Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Generate AI Report */}
            <div className="bg-white rounded-3xl p-8 border-4 border-purple-200 hover:border-purple-400 transition-all hover:scale-105">
              <div className="text-7xl mb-4 text-center">🧠</div>
              <h3 className="text-2xl font-bold text-gray-800 text-center mb-4">Generar Reporte IA</h3>
              <p className="text-gray-600 text-center mb-6">Profe Marce analiza tus datos y te explica qué significan</p>
              <Button
                onClick={generateAIReport}
                disabled={generatingReport || !projectData}
                className="w-full bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white rounded-full py-4 text-lg font-bold"
                data-testid="generate-ai-report-btn"
              >
                {generatingReport ? (
                  <>
                    <Loader className="w-5 h-5 mr-2 animate-spin" />
                    Analizando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 mr-2" />
                    {aiReport ? 'Regenerar' : 'Generar Reporte'}
                  </>
                )}
              </Button>
              {aiReport && (
                <p className="text-green-600 text-center mt-3 font-bold">✓ Reporte listo</p>
              )}
            </div>

            <div className="bg-white rounded-3xl p-8 border-4 border-red-200 hover:border-red-400 transition-all hover:scale-105">
              <div className="text-7xl mb-4 text-center">📝</div>
              <h3 className="text-2xl font-bold text-gray-800 text-center mb-4">Descargar PDF</h3>
              <p className="text-gray-600 text-center mb-6">
                {aiReport 
                  ? 'PDF completo con datos, gráficos y reporte de IA' 
                  : 'Guardá tu reporte en PDF (generá el reporte IA primero para incluirlo)'}
              </p>
              <Button
                onClick={downloadPDF}
                disabled={loading || !projectData}
                className="w-full bg-gradient-to-r from-red-500 to-pink-500 hover:from-red-600 hover:to-pink-600 text-white rounded-full py-4 text-lg font-bold"
                data-testid="download-pdf-btn"
              >
                {loading ? (
                  <>
                    <Loader className="w-5 h-5 mr-2 animate-spin" />
                    Generando...
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 mr-2" />
                    Descargar PDF
                  </>
                )}
              </Button>
            </div>

            <div className="bg-white rounded-3xl p-8 border-4 border-green-200 hover:border-green-400 transition-all hover:scale-105">
              <div className="text-7xl mb-4 text-center">💾</div>
              <h3 className="text-2xl font-bold text-gray-800 text-center mb-4">Exportar Proyecto</h3>
              <p className="text-gray-600 text-center mb-6">Guardá todo tu proyecto completo para continuar después</p>
              <Button
                onClick={exportProject}
                disabled={!projectData}
                className="w-full bg-gradient-to-r from-green-500 to-teal-500 hover:from-green-600 hover:to-teal-600 text-white rounded-full py-4 text-lg font-bold"
                data-testid="export-project-btn"
              >
                <Save className="w-5 h-5 mr-2" />
                Exportar Proyecto
              </Button>
            </div>
          </div>

          {/* AI Report Preview */}
          {aiReport && (
            <div className="bg-white rounded-3xl p-8 mt-8 border-4 border-purple-200">
              <div className="flex items-center gap-3 mb-6">
                <div className="text-5xl">🎯</div>
                <h3 className="text-2xl font-bold text-gray-800">Vista Previa del Reporte de IA</h3>
              </div>
              <div className="bg-purple-50 rounded-2xl p-6 prose prose-lg max-w-none max-h-96 overflow-y-auto">
                <p className="text-gray-700 whitespace-pre-wrap">{aiReport}</p>
              </div>
              <p className="text-sm text-gray-500 mt-4 text-center">
                Este reporte se incluirá en tu PDF al descargarlo
              </p>
            </div>
          )}

          {/* Instructions */}
          <div className="bg-white rounded-3xl p-8 mt-8 border-4 border-yellow-200">
            <div className="flex items-start gap-4">
              <div className="text-5xl">💡</div>
              <div>
                <h3 className="text-2xl font-bold text-gray-800 mb-3">¿Cómo usar las descargas?</h3>
                <ul className="space-y-2 text-lg text-gray-700">
                  <li>• <strong>PDF:</strong> Perfecto para imprimir y mostrar en clase</li>
                  <li>• <strong>Proyecto:</strong> Guardá todo para continuar después o compartir con tu profesor</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Descargar;
