import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, Paperclip, X } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const generateImageDeclaration = {
  name: "generateImage",
  description: "Generate an image using Imagen based on a text prompt. Call this when the user asks to generate, create, or draw an image.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "A detailed description of the image to generate."
      }
    },
    required: ["prompt"]
  }
};

interface Attachment {
  dataUrl: string;
  mimeType: string;
  name: string;
}

interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  attachments?: Attachment[];
}

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'model', content: "Hi there! I am Sakura's AI assistant. How can I help you today?" }
  ]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

    Array.from(files).forEach(file => {
      if (file.size > MAX_FILE_SIZE) {
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          role: 'model', 
          content: `⚠️ Could not attach **${file.name}**. File size exceeds the 5MB limit.` 
        }]);
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        setAttachments(prev => [...prev, {
          dataUrl,
          mimeType: file.type,
          name: file.name
        }]);
      };
      reader.onerror = () => {
        setMessages(prev => [...prev, { 
          id: Date.now().toString(), 
          role: 'model', 
          content: `⚠️ Failed to read file: **${file.name}**.` 
        }]);
      };
      reader.readAsDataURL(file);
    });
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachments.length === 0) || isLoading) return;

    const userText = input.trim();
    const currentAttachments = [...attachments];
    const userMsg: Message = { 
      id: Date.now().toString(), 
      role: 'user', 
      content: userText,
      attachments: currentAttachments
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setAttachments([]);
    setIsLoading(true);

    const modelMsgId = (Date.now() + 1).toString();
    let isFirstChunk = true;

    try {
      // Format history for Gemini
      const history = messages.map(msg => {
        const parts: any[] = [];
        if (msg.content) {
          parts.push({ text: msg.content });
        }
        if (msg.attachments) {
          msg.attachments.forEach(att => {
            const base64Data = att.dataUrl.split(',')[1];
            parts.push({
              inlineData: {
                data: base64Data,
                mimeType: att.mimeType
              }
            });
          });
        }
        return { role: msg.role, parts };
      });

      const currentUserParts: any[] = [];
      if (userText) {
        currentUserParts.push({ text: userText });
      }
      currentAttachments.forEach(att => {
        const base64Data = att.dataUrl.split(',')[1];
        currentUserParts.push({
          inlineData: {
            data: base64Data,
            mimeType: att.mimeType
          }
        });
      });

      const tools: any[] = [{ functionDeclarations: [generateImageDeclaration] }];
      if (isAdvancedMode) {
        tools.push({ googleSearch: {} });
      }

      const responseStream = await ai.models.generateContentStream({
        model: isAdvancedMode ? 'gemini-2.5-pro' : 'gemini-2.5-flash',
        contents: [
          ...history,
          { role: 'user', parts: currentUserParts }
        ],
        tools: tools,
        toolConfig: isAdvancedMode ? { includeServerSideToolInvocations: true } : undefined,
        config: {
          systemInstruction: "You are Sakura's AI assistant. You are helpful, friendly, and love anime and music. Keep your responses concise and engaging. You can also analyze photos provided by the user, and write or edit source code. Always use markdown code blocks when providing code. If the user asks you to generate an image, use the generateImage tool."
        }
      });

      let fullText = '';
      let functionCall: any = null;
      for await (const chunk of responseStream) {
        if (isFirstChunk) {
          setIsLoading(false);
          isFirstChunk = false;
          setMessages(prev => [...prev, { id: modelMsgId, role: 'model', content: '' }]);
        }
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          functionCall = chunk.functionCalls[0];
        }
        if (chunk.text) {
          fullText += chunk.text;
          setMessages(prev => prev.map(msg => 
            msg.id === modelMsgId ? { ...msg, content: fullText } : msg
          ));
        }
      }

      if (functionCall && functionCall.name === 'generateImage') {
        const prompt = functionCall.args.prompt;
        setMessages(prev => prev.map(msg => 
          msg.id === modelMsgId ? { ...msg, content: fullText + (fullText ? '\n\n' : '') + '*Generating image...*' } : msg
        ));
        
        try {
          const imageResponse = await ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: prompt,
            config: {
              numberOfImages: 1,
              outputMimeType: 'image/jpeg',
              aspectRatio: '1:1',
            },
          });
          const base64EncodeString = imageResponse.generatedImages[0].image.imageBytes;
          const imageUrl = `data:image/jpeg;base64,${base64EncodeString}`;
          
          setMessages(prev => prev.map(msg => 
            msg.id === modelMsgId ? { 
              ...msg, 
              content: fullText + (fullText ? '\n\n' : '') + `*Here is the image you requested:*`,
              attachments: [...(msg.attachments || []), { dataUrl: imageUrl, mimeType: 'image/jpeg', name: 'generated-image.jpg' }]
            } : msg
          ));
        } catch (imgError) {
          console.error("Image generation error:", imgError);
          setMessages(prev => prev.map(msg => 
            msg.id === modelMsgId ? { ...msg, content: fullText + (fullText ? '\n\n' : '') + '*[Failed to generate image]*' } : msg
          ));
        }
      }
    } catch (error: any) {
      console.error('Chat error:', error);
      let errorMessage = 'Oops! Something went wrong while trying to connect to my neural network.';
      
      if (error.message?.includes('API key not valid')) {
        errorMessage = '⚠️ **API Key Error**: The provided Gemini API key is invalid or missing.';
      } else if (error.message?.includes('quota')) {
        errorMessage = '⚠️ **Quota Exceeded**: The AI model has reached its usage limit. Please try again later.';
      } else if (error.message?.includes('fetch failed') || error.message?.includes('network')) {
        errorMessage = '⚠️ **Network Error**: Failed to connect to the AI service. Please check your internet connection.';
      } else if (error.message) {
        errorMessage = `⚠️ **Error**: ${error.message}`;
      }

      if (isFirstChunk) {
        setIsLoading(false);
        setMessages(prev => [...prev, { id: modelMsgId, role: 'model', content: errorMessage }]);
      } else {
        setMessages(prev => prev.map(msg => 
          msg.id === modelMsgId ? { ...msg, content: msg.content + `\n\n[Connection lost: ${errorMessage}]` } : msg
        ));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="card chat-container">
      <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ flex: 1 }}>
          <span className="section-label">◈ AI Assistant</span>
          <div className="section-line"></div>
        </div>
        <label className="advanced-ai-toggle" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', color: isAdvancedMode ? 'var(--neon-pink)' : 'var(--text-muted)', cursor: 'pointer', transition: 'color 0.2s' }}>
          <input 
            type="checkbox" 
            checked={isAdvancedMode} 
            onChange={(e) => setIsAdvancedMode(e.target.checked)} 
            style={{ accentColor: 'var(--neon-pink)', cursor: 'pointer' }}
          />
          Pro + Web Search
        </label>
      </div>
      
      <div className="chat-messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`chat-message ${msg.role}`}>
            <div className="chat-avatar">
              {msg.role === 'model' ? <Bot size={16} /> : <User size={16} />}
            </div>
            <div className="chat-bubble">
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="chat-message-attachments">
                  {msg.attachments.map((att, i) => (
                    att.mimeType.startsWith('image/') ? (
                      <img key={i} src={att.dataUrl} alt={att.name} className="chat-message-image" />
                    ) : (
                      <div key={i} className="chat-message-file">
                        <Paperclip size={14} />
                        <span>{att.name}</span>
                      </div>
                    )
                  ))}
                </div>
              )}
              {msg.content && (
                <div className="markdown-body">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ node, inline, className, children, ...props }: any) {
                        const match = /language-(\w+)/.exec(className || '');
                        return !inline && match ? (
                          <SyntaxHighlighter
                            style={vscDarkPlus as any}
                            language={match[1]}
                            PreTag="div"
                            {...props}
                          >
                            {String(children).replace(/\n$/, '')}
                          </SyntaxHighlighter>
                        ) : (
                          <code className={className} {...props}>
                            {children}
                          </code>
                        );
                      }
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="chat-message model">
            <div className="chat-avatar">
              <Bot size={16} />
            </div>
            <div className="chat-bubble loading">
              <Loader2 size={16} className="animate-spin" />
              <span>Thinking...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-wrapper">
        {attachments.length > 0 && (
          <div className="chat-attachments-preview">
            {attachments.map((att, i) => (
              <div key={i} className="chat-attachment-item" title={att.name}>
                {att.mimeType.startsWith('image/') ? (
                  <img src={att.dataUrl} alt={att.name} />
                ) : (
                  <div className="chat-attachment-file">
                    <Paperclip size={16} />
                  </div>
                )}
                <button type="button" onClick={() => removeAttachment(i)} className="chat-attachment-remove">
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={handleSend} className="chat-input-form">
          <input 
            type="file" 
            multiple 
            ref={fileInputRef} 
            onChange={handleFileSelect} 
            style={{ display: 'none' }} 
            accept="image/*,application/pdf,text/plain"
          />
          <button 
            type="button" 
            className="chat-attach-btn" 
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            aria-label="Attach file"
          >
            <Paperclip size={18} />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask me anything..."
            className="chat-input"
            disabled={isLoading}
          />
          <button type="submit" className="chat-submit" disabled={isLoading || (!input.trim() && attachments.length === 0)}>
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
