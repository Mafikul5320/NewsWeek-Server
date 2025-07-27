const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express')
const cors = require('cors');
const { default: Stripe } = require('stripe');
const app = express()
require('dotenv').config()
const port = process.env.PORT || 3000
app.use(express.json())
app.use(cors());
const stripe = require('stripe')(process.env.PAYMENT_KEY)




const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        const database = client.db("NewsWeek")
        const ArticleCollection = database.collection("Article")
        const SubscriptionCollection = database.collection("Subscription")
        const PaymentHistoryCollection = database.collection("Payment-History")
        const UserCollection = database.collection("User")

        app.post("/article", async (req, res) => {
            const data = req.body;
            try {
                const result = await ArticleCollection.insertOne(data);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to add article")
            }
        });

        app.get("/articles", async (req, res) => {
            const email = req.query.email;
            const params = req.query.id;
            try {
                if (email) {
                    const result = await ArticleCollection.find({ email: email }).toArray();
                    return res.status(200).send(result);
                }
                if (params) {
                    const result = await ArticleCollection.findOne({ _id: new ObjectId(params) });
                    return res.status(200).send(result);
                } else {
                    return res.status(400).send({ error: "Email query parameter is required" });
                }
            } catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        app.get("/all-articles", async (req, res) => {

            try {
                const result = await ArticleCollection.find().toArray();
                return res.status(200).send(result);
            }
            catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        app.get("/subscription", async (req, res) => {
            try {
                const result = await SubscriptionCollection.find().toArray();
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        })
        app.get("/payment", async (req, res) => {
            const id = req.query.id;
            const filter = { _id: new ObjectId(id) }
            try {
                const result = await SubscriptionCollection.findOne(filter)
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        });

        app.post("/create-payment-intent", async (req, res) => {
            const { amount } = req.body;
            try {
                const paymentIntent = await stripe.paymentIntents.create({
                    amount,
                    currency: 'usd',
                });

                res.json({
                    clientSecret: paymentIntent.client_secret
                });
            } catch (error) {
                res.status(500).json({ error: error.message });
                console.log(error)
            }
        });

        app.post("/create-payment-history", async (req, res) => {
            const data = req.body;
            try {
                const result = await PaymentHistoryCollection.insertOne(data);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        app.post("/user", async (req, res) => {
            const { email, displayName, photoURL, role, login_at } = req.body;
            const User = { email, displayName, photoURL, role, login_at };
            console.log(email, displayName, photoURL, role, login_at)
            try {
                const existingUser = await UserCollection.findOne({ email });
                console.log(existingUser)
                if (existingUser) {
                    return res.status(200).send({ message: "user already register", inserted: false });
                }
                const result = await UserCollection.insertOne(User);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        app.delete('/articles/:id', async (req, res) => {
            const articleId = req.params.id;

            try {
                const query = { _id: new ObjectId(articleId) };
                const result = await ArticleCollection.deleteOne(query);

                if (result.deletedCount === 1) {
                    res.status(200).send({ message: 'Article deleted successfully' });
                } else {
                    res.status(404).send({ message: 'Article not found' });
                }
            } catch (error) {
                console.error('Error deleting article:', error);
                res.status(500).send({ error: error.message });
            }
        });


        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {

    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('NewsWeek  is C o o k i n g')
})


app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
