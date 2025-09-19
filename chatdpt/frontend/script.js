const input = document.querySelector('#inputId')
const chatContainer = document.querySelector('#chat-container')
const askBtn = document.querySelector('#ask')
const threadId = Date.now().toString(36) + Math.random().toString(36).substring(2,8);
input.addEventListener('keyup', handleEnter)
ask.addEventListener('click', handleAsk)
const loading = document.createElement('div')

loading.className = `my-6 animate-pulse`
loading.textContent = `Thinking...`

async function generate(text) {
    /*
    1. append message to ui
    2. send  it to llm
    3. append response to ui
    */
    const msg = document.createElement('div')
    msg.className = `bg-neutral-800 p-3 rounded-xl ml-auto max-w-xs`
    msg.textContent = text
    chatContainer.appendChild(msg)
    input.value = ''

    chatContainer.appendChild(loading)

    //call server
    const assistantMessage = await callServer(text)


    const assistantMessageElement = document.createElement('div')
    assistantMessageElement.className = ` p-3 rounded-xl mr-auto w-full`
    assistantMessageElement.textContent = assistantMessage
    loading.remove();
    chatContainer.appendChild(assistantMessageElement)
}

async function callServer(inputText) {
    const response = await fetch('http://localhost:3000/chat', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({threadId ,message: inputText})
    }); 
    if(!response.ok){
        throw new Error('error while generating the response')
    }
    const result =await response.json(); 
    return result.message;
}

async function handleAsk(e) {
    const text = input.value.trim();
    if (!text) {
        return;
    }
   await generate(text);
}

async function handleEnter(e) {
    if (e.key === 'Enter') {
        const text = input.value.trim();
        if (!text) {
            return;
        }
       await generate(text);
    }


}